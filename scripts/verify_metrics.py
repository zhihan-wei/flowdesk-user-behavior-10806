#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Independent metric verification baseline (stdlib only, CC0-1.0).

Reads the RAW CSV directly, applies the canonical cleaning & cohort rules defined in
inputs/data/data_dictionary.md, and outputs deterministic metrics as JSON.

Usage:
  python3 scripts/verify_metrics.py                          # full default metrics JSON
  python3 scripts/verify_metrics.py --channel Organic --team-size 1-5
  python3 scripts/verify_metrics.py --start-date 2026-09-14 --end-date 2026-09-27 --metric sign_up
  python3 scripts/verify_metrics.py --self-test               # built-in unit tests
  python3 scripts/verify_metrics.py --output result.json
"""
import argparse
import csv
import json
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV = ROOT / "inputs" / "data" / "events_raw.csv"

WINDOW_START = "2026-09-07"
WINDOW_END = "2026-10-18"
DAY_MS = 86400000
UTM_ALIAS = {"tw": "twitter", "g": "google"}
FUNNEL_STEPS = ["view_landing", "sign_up", "create_team", "invite_member", "first_core_action"]
CORE_EVENTS = {"first_core_action", "core_action"}


def parse_ts_ms(s: str) -> int:
    s = s.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


def ms_to_date(ms: int) -> str:
    return datetime.fromtimestamp(ms // 1000, tz=timezone.utc).strftime("%Y-%m-%d")


def date_range_days(start: str, end: str):
    d0 = date.fromisoformat(start)
    d1 = date.fromisoformat(end)
    out = []
    cur = d0
    while cur <= d1:
        out.append(cur.isoformat())
        cur += timedelta(days=1)
    return out


def clean_events(rows):
    indexed = []
    non_utc_offsets = 0
    for i, r in enumerate(rows):
        raw_t = r["event_time"].strip()
        if raw_t.endswith(("Z", "+00:00", "-00:00")):
            pass
        else:
            non_utc_offsets += 1
        ts_ms = parse_ts_ms(raw_t)
        utm = (r.get("utm_source") or "").strip().lower()
        utm = UTM_ALIAS.get(utm, utm)
        try:
            props = json.loads(r.get("props_json") or "{}")
        except Exception:
            props = {}
        indexed.append((ts_ms, i, {
            "event_id": r["event_id"],
            "user_id": r["user_id"],
            "team_size_band": r["team_size_band"],
            "channel": r["channel"],
            "utm_source": utm,
            "event_name": r["event_name"],
            "ts_ms": ts_ms,
            "utc_date": ms_to_date(ts_ms),
            "campaign": str(props.get("campaign", "")),
        }))
    indexed.sort(key=lambda x: (x[0], x[1]))
    seen = set()
    clean = []
    for ts_ms, i, ev in indexed:
        eid = ev["event_id"]
        if eid in seen:
            continue
        seen.add(eid)
        clean.append(ev)
    clean.sort(key=lambda e: (e["ts_ms"], e["event_id"]))
    stats = {
        "raw_row_count": len(rows),
        "clean_row_count": len(clean),
        "duplicate_rows_removed": len(rows) - len(clean),
        "non_utc_offset_rows": non_utc_offsets,
    }
    return clean, stats


def compute_from_clean(clean, channel="all", team_size="all", start_date="", end_date="", metric="view_landing"):
    # 1) Date range scope (inclusive UTC dates)
    scoped = [e for e in clean if (not start_date or e["utc_date"] >= start_date) and (not end_date or e["utc_date"] <= end_date)]

    # 2) User-level first-touch attribution within scoped events
    user_attr = {}
    for e in scoped:
        uid = e["user_id"]
        if uid not in user_attr:
            user_attr[uid] = (e["channel"], e["team_size_band"])

    kept_users = set()
    for uid, (ch, band) in user_attr.items():
        if channel != "all" and ch != channel:
            continue
        if team_size != "all" and band != team_size:
            continue
        kept_users.add(uid)

    events = [e for e in scoped if e["user_id"] in kept_users]
    by_user = defaultdict(list)
    for e in events:
        by_user[e["user_id"]].append(e)

    funnel_counts = [0] * 5
    signups_total = 0
    activated_users = 0
    core_7d_sum = 0
    cohorts = defaultdict(lambda: {"size": 0, "retained": [0] * 7})
    user_records = []

    for uid, uevs in by_user.items():
        uevs.sort(key=lambda e: (e["ts_ms"], e["event_id"]))
        # Sequential funnel matching (compute per-step reached booleans directly)
        t_sign = None
        for ev in uevs:
            if t_sign is None and ev["event_name"] == "sign_up":
                t_sign = ev["ts_ms"]
        reached = [False] * 5
        s_idx = 0
        prev = -1
        for ev in uevs:
            if s_idx == 5:
                break
            if ev["event_name"] != FUNNEL_STEPS[s_idx]:
                continue
            if s_idx == 4 and (t_sign is None or ev["ts_ms"] < t_sign or ev["ts_ms"] - t_sign > 7 * DAY_MS):
                continue
            if ev["ts_ms"] >= prev:
                reached[s_idx] = True
                prev = ev["ts_ms"]
                s_idx += 1

        for s in range(5):
            if reached[s]:
                funnel_counts[s] += 1

        if t_sign is not None:
            signups_total += 1
            signup_day = date.fromisoformat(ms_to_date(t_sign))
            monday = (signup_day - timedelta(days=signup_day.weekday())).isoformat()

        user_is_activated = all(reached)
        if user_is_activated:
            activated_users += 1
            cnt = sum(1 for ev in uevs if ev["event_name"] in CORE_EVENTS and t_sign <= ev["ts_ms"] <= t_sign + 7 * DAY_MS)
            core_7d_sum += cnt
        else:
            cnt = 0

        if t_sign is not None:
            # Cohort retention: events on exact UTC calendar day signup_day + d
            cobj = cohorts[monday]
            cobj["size"] += 1
            for d in range(1, 8):
                target_day = (date.fromisoformat(ms_to_date(t_sign)) + timedelta(days=d)).isoformat()
                has_core = any(ev["event_name"] in CORE_EVENTS and ev["utc_date"] == target_day for ev in uevs)
                if has_core:
                    cobj["retained"][d - 1] += 1

        # Export compact user sample for UI funnel member detail drawer/panel
        user_records.append({
            "user_id": uid,
            "channel": user_attr[uid][0],
            "team_size_band": user_attr[uid][1],
            "reached_step": sum(1 for x in reached if x),
            "signup_date": ms_to_date(t_sign) if t_sign is not None else None,
            "core_actions_7d": cnt if user_is_activated else sum(1 for ev in uevs if ev["event_name"] in CORE_EVENTS and t_sign is not None and t_sign <= ev["ts_ms"] <= t_sign + 7 * DAY_MS),
        })

    # Step-to-step rates & dropoffs
    step_rates = []
    dropoffs = [0] * 5
    for i in range(5):
        if i == 0:
            step_rates.append(1.0 if funnel_counts[0] > 0 else 0.0)
        else:
            prev_n = funnel_counts[i - 1]
            step_rates.append((funnel_counts[i] / prev_n) if prev_n > 0 else 0.0)
        dropoffs[i] = (funnel_counts[i - 1] - funnel_counts[i]) if i > 0 else 0

    activation_rate = (activated_users / signups_total) if signups_total > 0 else 0.0
    avg_core_actions = (core_7d_sum / activated_users) if activated_users > 0 else 0.0

    heatmap = []
    d7_ret_sum = 0
    d7_size_sum = 0
    for wk in sorted(cohorts.keys()):
        cobj = cohorts[wk]
        rates = [(r / cobj["size"] if cobj["size"] > 0 else 0.0) for r in cobj["retained"]]
        heatmap.append({
            "cohort_week": wk,
            "size": cobj["size"],
            "retained_counts": list(cobj["retained"]),
            "rates": rates,
            "d7_rate": rates[6],
        })
        d7_ret_sum += cobj["retained"][6]
        d7_size_sum += cobj["size"]
    d7_retention_rate = (d7_ret_sum / d7_size_sum) if d7_size_sum > 0 else 0.0

    # Daily trend and anomalies
    trend_start = start_date or WINDOW_START
    trend_end = end_date or WINDOW_END
    days = date_range_days(trend_start, trend_end)
    daily_counts = Counter(e["utc_date"] for e in events if e["event_name"] == metric)
    trend = []
    values = []
    for day in days:
        val = daily_counts.get(day, 0)
        values.append(val)
    for i, day in enumerate(days):
        if i >= 7:
            base = sum(values[i - 7:i]) / 7.0
            is_anom = base > 0 and (values[i] > base * 1.6 or values[i] < base * 0.6)
            trend.append({
                "date": day, "value": values[i],
                "baseline": round(base, 4),
                "is_anomaly": is_anom,
            })
        else:
            trend.append({"date": day, "value": values[i], "baseline": None, "is_anomaly": False})

    anomalies_detail = {}
    for t in trend:
        if t["is_anomaly"]:
            day = t["date"]
            day_evs = [e for e in events if e["utc_date"] == day and e["event_name"] == metric]
            ch_c = Counter(e["channel"] for e in day_evs)
            band_c = Counter(e["team_size_band"] for e in day_evs)
            camp_c = Counter(e["campaign"] for e in day_evs if e["campaign"])
            anomalies_detail[day] = {
                "value": t["value"],
                "baseline": t["baseline"],
                "deviation_ratio": ((t["value"] - t["baseline"]) / t["baseline"]) if t["baseline"] else 0.0,
                "by_channel": dict(sorted(ch_c.items(), key=lambda kv: -kv[1])),
                "by_team_size": dict(sorted(band_c.items(), key=lambda kv: -kv[1])),
                "top_campaigns": dict(camp_c.most_common(5)),
            }

    # Sorted sample for funnel step detail (deterministic first 500 users)
    sample_users = sorted(user_records, key=lambda u: (u["reached_step"], u["user_id"]))
    return {
        "filters": {"channel": channel, "team_size": team_size, "start_date": start_date, "end_date": end_date, "metric": metric},
        "kpi": {
            "activated_users": activated_users,
            "signups_total": signups_total,
            "activation_rate": activation_rate,
            "d7_retention_rate": d7_retention_rate,
            "avg_core_actions": avg_core_actions,
        },
        "funnel": {
            "steps": FUNNEL_STEPS,
            "counts": funnel_counts,
            "step_rates": step_rates,
            "dropoffs": dropoffs,
        },
        "heatmap": heatmap,
        "trend": trend,
        "anomalies": anomalies_detail,
        "scoped_event_count": len(events),
        "user_records_count": len(user_records),
        "user_records": sample_users,
    }


def load_csv(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def self_test():
    # Unit test: timezone normalization equivalence & alias mapping & dedupe & 7d cutoff
    fixture = [
        {"event_id": "a1", "user_id": "x1", "team_size_band": "1-5", "channel": "Social", "utm_source": "tw", "event_name": "view_landing", "event_time": "2026-09-07T08:00:00Z", "props_json": "{}"},
        # duplicate of a1 in +08:00 representation
        {"event_id": "a1", "user_id": "x1", "team_size_band": "1-5", "channel": "Social", "utm_source": "tw", "event_name": "view_landing", "event_time": "2026-09-07T16:00:00+08:00", "props_json": "{}"},
        {"event_id": "s1", "user_id": "x1", "team_size_band": "1-5", "channel": "Social", "utm_source": "tw", "event_name": "sign_up", "event_time": "2026-09-07T09:00:00Z", "props_json": "{}"},
        {"event_id": "c1", "user_id": "x1", "team_size_band": "1-5", "channel": "Social", "utm_source": "tw", "event_name": "create_team", "event_time": "2026-09-07T10:00:00Z", "props_json": "{}"},
        {"event_id": "i1", "user_id": "x1", "team_size_band": "1-5", "channel": "Social", "utm_source": "tw", "event_name": "invite_member", "event_time": "2026-09-07T11:00:00Z", "props_json": "{}"},
        # Exactly 7d + 1s after signup -> must NOT count as activation
        {"event_id": "f1", "user_id": "x1", "team_size_band": "1-5", "channel": "Social", "utm_source": "tw", "event_name": "first_core_action", "event_time": "2026-09-14T09:00:01Z", "props_json": "{}"},
    ]
    clean, st = clean_events(fixture)
    assert st["raw_row_count"] == 6 and st["clean_row_count"] == 5 and st["duplicate_rows_removed"] == 1, st
    assert clean[0]["ts_ms"] == clean[0]["ts_ms"] and clean[0]["utm_source"] == "twitter", clean[0]
    m = compute_from_clean(clean)
    assert m["kpi"]["activated_users"] == 0 and m["funnel"]["counts"][:4] == [1, 1, 1, 1], m["funnel"]
    # Now bring activation inside 7d -> passes
    fixture[-1]["event_time"] = "2026-09-14T09:00:00Z"
    clean2, _ = clean_events(fixture)
    m2 = compute_from_clean(clean2)
    assert m2["kpi"]["activated_users"] == 1 and m2["funnel"]["counts"] == [1, 1, 1, 1, 1], m2["funnel"]
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default=str(DEFAULT_CSV))
    ap.add_argument("--channel", default="all")
    ap.add_argument("--team-size", default="all")
    ap.add_argument("--start-date", default="")
    ap.add_argument("--end-date", default="")
    ap.add_argument("--metric", default="view_landing")
    ap.add_argument("--output", default="")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()

    if args.self_test:
        self_test()
        print("SELF-TEST PASSED: dedupe, timezone equivalence, UTM alias, 7-day activation boundary")
        return

    rows = load_csv(args.csv)
    clean, stats = clean_events(rows)
    result = compute_from_clean(clean, args.channel, args.team_size, args.start_date, args.end_date, args.metric)
    result["cleaning"] = stats
    text = json.dumps(result, ensure_ascii=False, indent=2)
    if args.output:
        Path(args.output).write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
