// FlowDesk metrics.js — ES Module (browser + Node compatible, CC0-1.0)
// Implements the exact same canonical rules as scripts/verify_metrics.py.

export const WINDOW_START = "2026-09-07";
export const WINDOW_END = "2026-10-18";
export const DAY_MS = 86400000;
export const UTM_ALIAS = { tw: "twitter", g: "google" };
export const FUNNEL_STEPS = ["view_landing", "sign_up", "create_team", "invite_member", "first_core_action"];
export const CORE_EVENTS = new Set(["first_core_action", "core_action"]);

export const CSV_HEADER = ["event_id", "user_id", "team_size_band", "channel", "utm_source", "event_name", "event_time", "props_json"];

// RFC-4180-style CSV parser handling quoted fields and escaped double quotes
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field); field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      if (field.length > 0 || row.length > 0) {
        row.push(field); rows.push(row); row = []; field = "";
      }
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const header = rows[0];
  return rows.slice(1).filter(r => r.length === header.length).map(r => {
    const obj = {};
    for (let i = 0; i < header.length; i++) obj[header[i]] = r[i];
    return obj;
  });
}

export function parseTsMs(s) {
  return Date.parse(s.trim());
}

export function msToDate(ms) {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().slice(0, 10);
}

export function dateRangeDays(start, end) {
  const out = [];
  let cur = Date.parse(start + "T00:00:00Z");
  const last = Date.parse(end + "T00:00:00Z");
  while (cur <= last) {
    out.push(msToDate(cur));
    cur += DAY_MS;
  }
  return out;
}

function mondayOf(dateStr) {
  const ms = Date.parse(dateStr + "T00:00:00Z");
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Monday -> 0
  return msToDate(ms - dow * DAY_MS);
}

function round4(x) {
  return Math.round(x * 10000) / 10000;
}

export function cleanEvents(rows) {
  const indexed = [];
  let nonUtc = 0;
  rows.forEach((r, i) => {
    const rawT = (r.event_time || "").trim();
    if (rawT.endsWith("Z") || rawT.endsWith("+00:00") || rawT.endsWith("-00:00")) {
      // UTC representation
    } else {
      nonUtc++;
    }
    const ts_ms = parseTsMs(rawT);
    let utm = (r.utm_source || "").trim().toLowerCase();
    utm = Object.prototype.hasOwnProperty.call(UTM_ALIAS, utm) ? UTM_ALIAS[utm] : utm;
    let props = {};
    try { props = JSON.parse(r.props_json || "{}"); } catch (_) { props = {}; }
    indexed.push({
      _origIdx: i,
      event_id: r.event_id,
      user_id: r.user_id,
      team_size_band: r.team_size_band,
      channel: r.channel,
      utm_source: utm,
      event_name: r.event_name,
      ts_ms,
      utc_date: msToDate(ts_ms),
      campaign: props.campaign ? String(props.campaign) : "",
    });
  });
  indexed.sort((a, b) => (a.ts_ms - b.ts_ms) || (a._origIdx - b._origIdx));
  const seen = new Set();
  const clean = [];
  for (const ev of indexed) {
    if (seen.has(ev.event_id)) continue;
    seen.add(ev.event_id);
    clean.push(ev);
  }
  clean.sort((a, b) => (a.ts_ms - b.ts_ms) || (a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0));
  const stats = {
    raw_row_count: rows.length,
    clean_row_count: clean.length,
    duplicate_rows_removed: rows.length - clean.length,
    non_utc_offset_rows: nonUtc,
  };
  return { clean, stats };
}

export function getScopedEvents(clean, filters = {}) {
  const channel = filters.channel || "all";
  const teamSize = filters.team_size || "all";
  const startDate = filters.start_date || "";
  const endDate = filters.end_date || "";
  const scoped = clean.filter(e =>
    (!startDate || e.utc_date >= startDate) && (!endDate || e.utc_date <= endDate)
  );
  const userAttr = new Map();
  for (const e of scoped) {
    if (!userAttr.has(e.user_id)) userAttr.set(e.user_id, [e.channel, e.team_size_band]);
  }
  const keptUsers = new Set();
  for (const [uid, [ch, band]] of userAttr.entries()) {
    if (channel !== "all" && ch !== channel) continue;
    if (teamSize !== "all" && band !== teamSize) continue;
    keptUsers.add(uid);
  }
  return clean.slice(0, 0).concat(scoped.filter(e => keptUsers.has(e.user_id)));
}

export function computeFromClean(clean, filters = {}) {
  const channel = filters.channel || "all";
  const teamSize = filters.team_size || "all";
  const startDate = filters.start_date || "";
  const endDate = filters.end_date || "";
  const metric = filters.metric || "view_landing";

  const events = getScopedEvents(clean, { channel, team_size: teamSize, start_date: startDate, end_date: endDate });
  // Rebuild userAttr for attribute labels (same earliest scoped event order)
  const scoped = clean.filter(e => (!startDate || e.utc_date >= startDate) && (!endDate || e.utc_date <= endDate));
  const userAttrMap = new Map();
  for (const e of scoped) if (!userAttrMap.has(e.user_id)) userAttrMap.set(e.user_id, [e.channel, e.team_size_band]);

  const byUser = new Map();
  for (const e of events) {
    if (!byUser.has(e.user_id)) byUser.set(e.user_id, []);
    byUser.get(e.user_id).push(e);
  }

  const funnelCounts = [0, 0, 0, 0, 0];
  let signupsTotal = 0;
  let activatedUsers = 0;
  let core7dSum = 0;
  const cohorts = new Map();
  const userRecords = [];

  for (const [uid, uevsRaw] of byUser.entries()) {
    const uevs = uevsRaw.slice().sort((a, b) => (a.ts_ms - b.ts_ms) || (a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0));
    let tSign = null;
    for (const ev of uevs) { if (tSign === null && ev.event_name === "sign_up") tSign = ev.ts_ms; }

    const reached = [false, false, false, false, false];
    let sIdx = 0, prev = -1;
    for (const ev of uevs) {
      if (sIdx === 5) break;
      if (ev.event_name !== FUNNEL_STEPS[sIdx]) continue;
      if (sIdx === 4 && (tSign === null || ev.ts_ms < tSign || ev.ts_ms - tSign > 7 * DAY_MS)) continue;
      if (ev.ts_ms >= prev) {
        reached[sIdx] = true;
        prev = ev.ts_ms;
        sIdx++;
      }
    }
    for (let s = 0; s < 5; s++) if (reached[s]) funnelCounts[s]++;

    const signupDayStr = tSign !== null ? msToDate(tSign) : null;
    const reachedCount = reached.filter(Boolean).length;
    const isActivated = reachedCount === 5;
    let cntInWindow = 0;
    if (tSign !== null) {
      for (const ev of uevs) {
        if (CORE_EVENTS.has(ev.event_name) && ev.ts_ms >= tSign && ev.ts_ms <= tSign + 7 * DAY_MS) cntInWindow++;
      }
    }
    if (isActivated) {
      activatedUsers++;
      core7dSum += cntInWindow;
    }
    if (tSign !== null) signupsTotal++;

    if (tSign !== null) {
      const wk = mondayOf(signupDayStr);
      if (!cohorts.has(wk)) cohorts.set(wk, { size: 0, retained: [0, 0, 0, 0, 0, 0, 0] });
      const cobj = cohorts.get(wk);
      cobj.size++;
      const baseDayMs = Date.parse(signupDayStr + "T00:00:00Z");
      for (let d = 1; d <= 7; d++) {
        const targetDay = msToDate(baseDayMs + d * DAY_MS);
        const hasCore = uevs.some(ev => CORE_EVENTS.has(ev.event_name) && ev.utc_date === targetDay);
        if (hasCore) cobj.retained[d - 1]++;
      }
    }

    const attr = userAttrMap.get(uid) || [userAttrMap.get(uid)?.[0] || "unknown", "unknown"];
    userRecords.push({
      user_id: uid,
      channel: attr[0],
      team_size_band: attr[1],
      reached_step: reachedCount,
      signup_date: signupDayStr,
      core_actions_7d: cntInWindow,
    });
  }

  const stepRates = [];
  const dropoffs = [0, 0, 0, 0, 0];
  for (let i = 0; i < 5; i++) {
    if (i === 0) stepRates.push(funnelCounts[0] > 0 ? 1.0 : 0.0);
    else stepRates.push(funnelCounts[i - 1] > 0 ? funnelCounts[i] / funnelCounts[i - 1] : 0.0);
    dropoffs[i] = i > 0 ? funnelCounts[i - 1] - funnelCounts[i] : 0;
  }

  const activationRate = signupsTotal > 0 ? activatedUsers / signupsTotal : 0;
  const avgCoreActions = activatedUsers > 0 ? core7dSum / activatedUsers : 0;

  const wks = Array.from(cohorts.keys()).sort();
  const heatmap = [];
  let d7RetSum = 0, d7SizeSum = 0;
  for (const wk of wks) {
    const c = cohorts.get(wk);
    const rates = c.retained.map(r => (c.size > 0 ? r / c.size : 0));
    heatmap.push({ cohort_week: wk, size: c.size, retained_counts: c.retained.slice(), rates, d7_rate: rates[6] });
    d7RetSum += c.retained[6];
    d7SizeSum += c.size;
  }
  const d7RetentionRate = d7SizeSum > 0 ? d7RetSum / d7SizeSum : 0;

  const trendStart = startDate || WINDOW_START;
  const trendEnd = endDate || WINDOW_END;
  const days = dateRangeDays(trendStart, trendEnd);
  const daily = new Map();
  for (const e of events) if (e.event_name === metric) daily.set(e.utc_date, (daily.get(e.utc_date) || 0) + 1);
  const values = days.map(d => daily.get(d) || 0);
  const trend = [];
  const anomalies = {};
  for (let i = 0; i < days.length; i++) {
    if (i >= 7) {
      let s = 0; for (let j = i - 7; j < i; j++) s += values[j];
      const base = s / 7.0;
      const isAnom = base > 0 && (values[i] > base * 1.6 || values[i] < base * 0.6);
      trend.push({ date: days[i], value: values[i], baseline: round4(base), is_anomaly: isAnom });
      if (isAnom) {
        const day = days[i];
        const dayEvs = events.filter(e => e.utc_date === day && e.event_name === metric);
        const byCh = new Map(), byBand = new Map(), byCamp = new Map();
        for (const e of dayEvs) {
          byCh.set(e.channel, (byCh.get(e.channel) || 0) + 1);
          byBand.set(e.team_size_band, (byBand.get(e.team_size_band) || 0) + 1);
          if (e.campaign) byCamp.set(e.campaign, (byCamp.get(e.campaign) || 0) + 1);
        }
        const toSortedObj = (m) => {
          const arr = Array.from(m.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
          const o = {}; for (const [k, v] of arr) o[k] = v; return o;
        };
        const toTopObj = (m, n) => {
          const arr = Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, n);
          const o = {}; for (const [k, v] of arr) o[k] = v; return o;
        };
        const bRounded = round4(base);
        anomalies[day] = {
          value: values[i],
          baseline: bRounded,
          deviation_ratio: bRounded ? (values[i] - bRounded) / bRounded : 0,
          by_channel: toSortedObj(byCh),
          by_team_size: toSortedObj(byBand),
          top_campaigns: toTopObj(byCamp, 5),
        };
      }
    } else {
      trend.push({ date: days[i], value: values[i], baseline: null, is_anomaly: false });
    }
  }

  const sampleUsers = userRecords.slice().sort((a, b) => (a.reached_step - b.reached_step) || (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));

  return {
    filters: { channel, team_size: teamSize, start_date: startDate, end_date: endDate, metric },
    kpi: {
      activated_users: activatedUsers,
      signups_total: signupsTotal,
      activation_rate: activationRate,
      d7_retention_rate: d7RetentionRate,
      avg_core_actions: avgCoreActions,
    },
    funnel: {
      steps: FUNNEL_STEPS,
      counts: funnelCounts,
      step_rates: stepRates,
      dropoffs,
    },
    heatmap,
    trend,
    anomalies,
    scoped_event_count: events.length,
    user_records_count: userRecords.length,
    user_records: sampleUsers,
  };
}

export function computeAll(rows, filters = {}) {
  const { clean, stats } = cleanEvents(rows);
  const result = computeFromClean(clean, filters);
  result.cleaning = stats;
  return result;
}

export function exportScopedCSV(clean, filters = {}) {
  const evs = getScopedEvents(clean, filters);
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  // Export clean canonical CSV with original field set (normalized utm_source & UTC Z time)
  const lines = [CSV_HEADER.join(",")];
  for (const e of evs) {
    const props = JSON.stringify({ campaign: e.campaign });
    // Preserve original compact props shape for export consistency
    const rowObj = [
      e.event_id, e.user_id, e.team_size_band, e.channel, e.utm_source,
      e.event_name, new Date(e.ts_ms).toISOString().replace(".000Z", "Z"),
      props,
    ];
    lines.push(rowObj.map(esc).join(","));
  }
  return { csvText: lines.join("\n") + "\n", rowCount: evs.length };
}
