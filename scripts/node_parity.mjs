#!/usr/bin/env node
// Cross-checks browser metric module (reference/app/js/metrics.js) against the independent
// Python baseline (scripts/verify_metrics.py) across 16 filter scenarios. CC0-1.0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseCSV, computeAll } from '../reference/app/js/metrics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CSV = path.join(ROOT, 'reference/app/data/events_raw.csv');

const cases = [
  { name: 'default_unfiltered', f: {} },
  { name: 'channel_Organic', f: { channel: 'Organic' } },
  { name: 'channel_PaidSearch', f: { channel: 'Paid Search' } },
  { name: 'channel_Social', f: { channel: 'Social' } },
  { name: 'band_1-5', f: { team_size: '1-5' } },
  { name: 'band_6-20', f: { team_size: '6-20' } },
  { name: 'band_21+', f: { team_size: '21+' } },
  { name: 'cross_Organic_1-5', f: { channel: 'Organic', team_size: '1-5' } },
  { name: 'cross_PaidSearch_6-20', f: { channel: 'Paid Search', team_size: '6-20' } },
  { name: 'cross_Social_21+', f: { channel: 'Social', team_size: '21+' } },
  { name: 'date_mid_2w', f: { start_date: '2026-09-14', end_date: '2026-09-27' } },
  { name: 'date_first7d_no_anomaly', f: { start_date: '2026-09-07', end_date: '2026-09-13' } },
  { name: 'date_plus_channel_empty_check', f: { start_date: '2026-09-08', end_date: '2026-09-08', channel: 'Email', team_size: '21+' } },
  { name: 'metric_sign_up', f: { metric: 'sign_up' } },
  { name: 'metric_first_core_action', f: { metric: 'first_core_action' } },
  { name: 'social_twitter_anomaly_0919', f: { channel: 'Social', team_size: '1-5', metric: 'view_landing' } },
];

function deepCompare(a, b, pathStr = '$', diffs = []) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > 1e-9) {
      diffs.push(`${pathStr}: py=${a} js=${b} diff=${a - b}`);
    }
    return diffs;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { diffs.push(`${pathStr}.length py=${a.length} js=${b.length}`); return diffs; }
    for (let i = 0; i < a.length; i++) deepCompare(a[i], b[i], `${pathStr}[${i}]`, diffs);
    return diffs;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (JSON.stringify(ka) !== JSON.stringify(kb)) {
      diffs.push(`${pathStr} keys mismatch: py=${JSON.stringify(ka)} js=${JSON.stringify(kb)}`);
      return diffs;
    }
    for (const k of ka) deepCompare(a[k], b[k], `${pathStr}.${k}`, diffs);
    return diffs;
  }
  if (a !== b) diffs.push(`${pathStr}: py=${JSON.stringify(a)} js=${JSON.stringify(b)}`);
  return diffs;
}

const csvText = fs.readFileSync(CSV, 'utf8');
const rows = parseCSV(csvText);

const results = [];
let allOk = true;

for (const c of cases) {
  const args = [path.join(ROOT, 'scripts/verify_metrics.py'), '--csv', CSV];
  if (c.f.channel) args.push('--channel', c.f.channel);
  if (c.f.team_size) args.push('--team-size', c.f.team_size);
  if (c.f.start_date) args.push('--start-date', c.f.start_date);
  if (c.f.end_date) args.push('--end-date', c.f.end_date);
  if (c.f.metric) args.push('--metric', c.f.metric);
  const pyRes = JSON.parse(execFileSync('python3', args, { encoding: 'utf8' }));
  const jsRes = computeAll(rows, c.f);
  const keysToCompare = ['cleaning', 'kpi', 'funnel', 'heatmap', 'trend', 'anomalies', 'scoped_event_count', 'user_records_count', 'user_records'];
  const subPy = {}, subJs = {};
  for (const k of keysToCompare) { subPy[k] = pyRes[k]; subJs[k] = jsRes[k]; }
  const diffs = deepCompare(subPy, subJs);
  const ok = diffs.length === 0;
  if (!ok) allOk = false;
  results.push({ case: c.name, pass: ok, diff_count: diffs.length, diffs_sample: diffs.slice(0, 5), kpi_activated: jsRes.kpi.activated_users, funnel_counts: jsRes.funnel.counts, scoped_event_count: jsRes.scoped_event_count });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${c.name} | activated=${jsRes.kpi.activated_users} | funnel=${JSON.stringify(jsRes.funnel.counts)} | scoped_events=${jsRes.scoped_event_count}${ok ? '' : ' | ' + diffs.slice(0, 3).join('; ')}`);
}

const summary = { total_cases: cases.length, passed: results.filter(r => r.pass).length, all_pass: allOk, results };
const outIdx = process.argv.indexOf('--out');
if (outIdx >= 0 && process.argv[outIdx + 1]) {
  fs.writeFileSync(process.argv[outIdx + 1], JSON.stringify(summary, null, 2) + '\n', 'utf8');
}
if (!allOk) process.exit(1);
