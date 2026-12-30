#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Deterministic synthetic event generator for FlowDesk user-behavior dataset (CC0-1.0).

Produces exactly 12,000 raw rows with:
- ~2% duplicate event_id rows
- ~3% non-UTC timezone offsets (+08:00 / -05:00) encoding the same true instants
- UTM source aliases ("tw" -> "twitter", "g" -> "google")
- 5 weekly signup cohorts (2026-09-07 .. 2026-10-11), each with full Day-1..Day-7 follow-up inside the 42-day window
- 3 deliberate traffic anomalies (two spikes, one dip) with observable campaign tags in props_json

Run: python3 scripts/generate_data.py
"""
import csv
import json
import random
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

SEED = 20261229
ROOT = Path(__file__).resolve().parent.parent
OUT_RAW = ROOT / "inputs" / "data" / "events_raw.csv"
OUT_APP = ROOT / "reference" / "app" / "data" / "events_raw.csv"
TARGET_RAW_ROWS = 12000

T0 = datetime(2026, 9, 7, 0, 0, 0, tzinfo=timezone.utc)  # Monday
WINDOW_DAYS = 42  # 2026-09-07 .. 2026-10-18 inclusive

CHANNELS = ["Organic", "Paid Search", "Referral", "Social", "Email"]
CHANNEL_W = [0.30, 0.25, 0.15, 0.20, 0.10]
BANDS = ["1-5", "6-20", "21+"]
BAND_W = [0.50, 0.32, 0.18]

# Activation probabilities by step baseline
P_CREATE = 0.86
P_INVITE = 0.81
P_ACT = 0.76

# Daily repeat core_action probability for activated vs non-activated users (day 1..7)
RET_ACT = {1: 0.44, 2: 0.34, 3: 0.29, 4: 0.27, 5: 0.25, 6: 0.23, 7: 0.33}
RET_NON = {1: 0.09, 2: 0.06, 3: 0.05, 4: 0.05, 5: 0.04, 6: 0.04, 7: 0.07}


def pick(rng, items, weights):
    return rng.choices(items, weights=weights, k=1)[0]


def iso_z(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def main():
    rng = random.Random(SEED)
    rows = []  # list of dicts with true_utc datetime
    seq = 0

    def add_event(uid, band, channel, utm, ename, dt, campaign="always_on", medium="organic"):
        nonlocal seq
        seq += 1
        props = {"utm_medium": medium, "campaign": campaign, "surface": "web"}
        rows.append({
            "event_id": f"ev_{seq:06d}",
            "user_id": uid,
            "team_size_band": band,
            "channel": channel,
            "utm_source": utm,
            "event_name": ename,
            "true_utc": dt.replace(microsecond=0),
            "props_json": json.dumps(props, sort_keys=True, separators=(",", ":")),
        })

    utm_map = {"Organic": "google", "Paid Search": "g", "Referral": "partner_blog", "Social": "tw", "Email": "newsletter"}

    n_signups = 1650  # 330 per cohort x 5 cohorts
    per_cohort = n_signups // 5
    user_no = 0

    for week in range(5):
        for _ in range(per_cohort):
            user_no += 1
            uid = f"u_{user_no:05d}"
            channel = pick(rng, CHANNELS, CHANNEL_W)
            band = pick(rng, BANDS, BAND_W)
            ch_boost = {"Organic": 0.03, "Paid Search": -0.03, "Referral": 0.06, "Social": -0.05, "Email": 0.02}[channel]
            band_boost = {"1-5": -0.02, "6-20": 0.02, "21+": 0.04}[band]
            day_off = week * 7 + rng.randrange(0, 7)
            base_dt = T0 + timedelta(days=day_off, hours=rng.randint(7, 19), minutes=rng.randint(0, 59))

            # 1 landing before signup
            lead_hours = rng.choice([2, 5, 12, 20, 28])
            t_land = base_dt - timedelta(hours=lead_hours, minutes=rng.randint(1, 50))
            if t_land < T0:
                t_land = T0 + timedelta(minutes=user_no)
            add_event(uid, band, channel, utm_map[channel], "view_landing", t_land)
            last_land = t_land
            # 30% have a second pre-signup landing view (always strictly before signup)
            if rng.random() < 0.30 and base_dt - t_land > timedelta(hours=4):
                t_land2 = t_land + timedelta(minutes=rng.randint(60, 140))
                add_event(uid, band, channel, utm_map[channel], "view_landing", t_land2)
                last_land = t_land2

            # 2 signup (always strictly after last landing)
            t_sign = max(base_dt, last_land + timedelta(hours=1, minutes=rng.randint(1, 40)))
            add_event(uid, band, channel, utm_map[channel], "sign_up", t_sign, medium="signup")

            t_create = t_sign + timedelta(hours=rng.randint(1, 8), minutes=rng.randint(1, 45))
            t_invite = t_create + timedelta(hours=rng.randint(1, 6), minutes=rng.randint(1, 50))
            t_fca = t_invite + timedelta(hours=rng.randint(1, 7), minutes=rng.randint(1, 30))

            has_create = rng.random() < min(0.97, P_CREATE + ch_boost + band_boost)
            has_invite = False
            has_act = False
            if has_create:
                add_event(uid, band, channel, utm_map[channel], "create_team", t_create, medium="inapp")
                has_invite = rng.random() < min(0.96, P_INVITE + ch_boost + band_boost)
            if has_invite:
                add_event(uid, band, channel, utm_map[channel], "invite_member", t_invite, medium="inapp")
                has_act = rng.random() < min(0.95, P_ACT + ch_boost + band_boost)

            if has_act and (t_fca - t_sign) <= timedelta(days=7):
                add_event(uid, band, channel, utm_map[channel], "first_core_action", t_fca, medium="inapp")
            else:
                has_act = False

            # Repeat core_action events across days 1..7 for retention heatmap (strictly after t_fca)
            ret_map = RET_ACT if has_act else RET_NON
            for d in range(1, 8):
                if rng.random() < ret_map[d]:
                    day_start = (t_sign + timedelta(days=d)).replace(hour=0, minute=0, second=0)
                    cand = day_start + timedelta(hours=rng.randint(6, 20), minutes=rng.randint(0, 59))
                    after_ref = t_fca if has_act else t_sign
                    if cand <= after_ref:
                        cand = after_ref + timedelta(hours=1, minutes=rng.randint(1, 30))
                    if cand < T0 + timedelta(days=WINDOW_DAYS):
                        add_event(uid, band, channel, utm_map[channel], "core_action", cand, medium="inapp")

    # Anomaly 1: Day 12 (2026-09-19) Social / 1-5 positive spike with KOL campaign + UTM alias tw/twitter
    for i in range(320):
        dt = T0 + timedelta(days=12, hours=rng.randint(9, 22), minutes=rng.randint(0, 59))
        utm = "tw" if i % 2 == 0 else "twitter"
        add_event(f"anon_kol_{i:04d}", "1-5", "Social", utm, "view_landing", dt, campaign="kol_launch_sep19", medium="social")

    # Anomaly 2: Day 21 (2026-09-28) Paid Search / 6-20 spike with SEM campaign + UTM alias g/google
    for i in range(250):
        dt = T0 + timedelta(days=21, hours=rng.randint(8, 20), minutes=rng.randint(0, 59))
        utm = "g" if i % 2 == 0 else "google"
        add_event(f"anon_sem_{i:04d}", "6-20", "Paid Search", utm, "view_landing", dt, campaign="sem_push_sep28", medium="cpc")

    # Anomaly 3: Day 30 (2026-10-07) landing tracking outage dip (drop ~57% of current day-30 landings)
    day30_lands = [r for r in rows if r["event_name"] == "view_landing" and (r["true_utc"] - T0).days == 30]
    drop_ids = {r["event_id"] for i, r in enumerate(day30_lands) if i % 7 < 4}
    rows = [r for r in rows if r["event_id"] not in drop_ids]

    # Exact quota plan: 11,765 unique canonical events + 235 exact duplicate rows = 12,000 raw rows
    n_dups = 235
    target_unique = TARGET_RAW_ROWS - n_dups
    safe_days = [d for d in range(WINDOW_DAYS) if d not in (12, 21, 30)]
    need = target_unique - len(rows)
    assert need >= 0, f"core events already exceed target: {len(rows)}"
    # Water-filling across non-anomaly days so every safe day has equal landing totals
    day_counts = {d: 0 for d in safe_days}
    for r in rows:
        if r["event_name"] == "view_landing":
            dd = (r["true_utc"] - T0).days
            if dd in day_counts:
                day_counts[dd] += 1
    for k in range(need):
        d = min(safe_days, key=lambda x: (day_counts[x], x))
        day_counts[d] += 1
        dt = T0 + timedelta(days=d, hours=(k * 7) % 16 + 6, minutes=(k * 13) % 60)
        ch = CHANNELS[k % len(CHANNELS)]
        add_event(f"anon_base_{k:05d}", BANDS[k % 3], ch, utm_map[ch], "view_landing", dt)

    # Inject exact n_dups duplicate rows (identical event_id & payload)
    dup_sources = rng.sample(rows, n_dups)
    for d in dup_sources:
        rows.append(dict(d))

    assert len(rows) == TARGET_RAW_ROWS, len(rows)

    # Shuffle deterministically so duplicates & timezones are interleaved
    rng.shuffle(rows)

    # Format ~3% non-UTC offsets (+08:00 or -05:00) without changing true UTC instants
    tz_choices = [8, -5]
    out_rows = []
    tz_count = 0
    for i, r in enumerate(rows):
        if i % 33 == 7:  # 3.03% of rows
            off = tz_choices[(i // 33) % 2]
            tz_count += 1
            local_dt = r["true_utc"] + timedelta(hours=off)
            suffix = f"{off:+03d}:00"
            t_str = local_dt.strftime("%Y-%m-%dT%H:%M:%S") + suffix
        else:
            t_str = iso_z(r["true_utc"])
        out_rows.append([
            r["event_id"], r["user_id"], r["team_size_band"], r["channel"],
            r["utm_source"], r["event_name"], t_str, r["props_json"],
        ])

    OUT_RAW.parent.mkdir(parents=True, exist_ok=True)
    with OUT_RAW.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["event_id", "user_id", "team_size_band", "channel", "utm_source", "event_name", "event_time", "props_json"])
        w.writerows(out_rows)

    OUT_APP.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(OUT_RAW, OUT_APP)

    print(json.dumps({
        "seed": SEED,
        "raw_rows": len(out_rows),
        "unique_event_ids": len({r["event_id"] for r in rows}),
        "duplicate_rows": len(out_rows) - len({r["event_id"] for r in rows}),
        "non_utc_offset_rows": tz_count,
        "window_utc": "2026-09-07 .. 2026-10-18",
        "output": str(OUT_RAW.relative_to(ROOT)),
        "app_copy": str(OUT_APP.relative_to(ROOT)),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
