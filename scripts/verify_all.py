#!/usr/bin/env python3
"""One-click verification for the FlowDesk user behavior dashboard package (CC0-1.0).

Pure Python standard library. Usage from package root:
    python3 scripts/verify_all.py
    python3 scripts/verify_all.py --skip-node
    python3 scripts/verify_all.py --write-manifest   # regenerate MANIFEST.sha256
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

REQUIRED_PATHS = [
    "brief/brief.md",
    "inputs/data/events_raw.csv",
    "inputs/data/data_dictionary.md",
    "inputs/design/reference_mock.png",
    "inputs/docs/visual_style.md",
    "reference/README.md",
    "reference/app/index.html",
    "reference/app/styles.css",
    "reference/app/js/app.js",
    "reference/app/js/metrics.js",
    "reference/app/data/events_raw.csv",
    "rubric/acceptance_rubric.md",
    "rubric/scoring_guide.md",
    "SOURCES_AND_LICENSE.md",
]

results = []


def report(name, ok, detail=""):
    results.append((name, ok))
    tag = "PASS" if ok is True else ("SKIP" if ok is None else "FAIL")
    print(f"[{tag}] {name}" + (f" — {detail}" if detail else ""))


def sha256_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def iter_manifest_files():
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT).as_posix()
        if rel == "MANIFEST.sha256" or rel.startswith(".git/") or "/.git/" in rel:
            continue
        if "__pycache__" in rel or rel.endswith(".pyc") or rel.endswith(".DS_Store"):
            continue
        yield rel, p


def run_py(script, args=()):
    proc = subprocess.run([sys.executable, str(ROOT / script), *args],
                          capture_output=True, text=True, timeout=60)
    return proc.returncode, proc.stdout, proc.stderr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-node", action="store_true")
    ap.add_argument("--write-manifest", action="store_true")
    args = ap.parse_args()

    # 1. Structure
    missing = [rel for rel in REQUIRED_PATHS if not (ROOT / rel).is_file() or (ROOT / rel).stat().st_size == 0]
    report("four_part_structure_complete", not missing, f"{len(REQUIRED_PATHS)} required files checked" if not missing else f"missing: {missing}")

    # 2. CSV byte identity & row count
    csv_in = ROOT / "inputs/data/events_raw.csv"
    csv_app = ROOT / "reference/app/data/events_raw.csv"
    if csv_in.exists() and csv_app.exists():
        same = sha256_file(csv_in) == sha256_file(csv_app)
        n_lines = len(csv_in.read_text(encoding="utf-8").strip().splitlines()) - 1
        report("csv_identical_and_12000_rows", same and n_lines == 12000, f"identical={same}, data_rows={n_lines}")

    # 3. Self-test
    rc, out, err = run_py("scripts/verify_metrics.py", ["--self-test"])
    report("verify_metrics_self_test", rc == 0, (out.strip().splitlines()[-1] if out.strip() else err.strip()[-200:]))

    # 4. Default metrics exact match
    rc, out, err = run_py("scripts/verify_metrics.py")
    if rc == 0:
        d = json.loads(out)
        k = d["kpi"]
        ok = (
            d["cleaning"] == {"raw_row_count": 12000, "clean_row_count": 11765, "duplicate_rows_removed": 235, "non_utc_offset_rows": 364}
            and k["activated_users"] == 913 and k["signups_total"] == 1650
            and abs(k["activation_rate"] - 913 / 1650) < 1e-12
            and abs(k["d7_retention_rate"] - 350 / 1650) < 1e-12
            and abs(k["avg_core_actions"] - 2.968236582694414) < 1e-12
            and d["funnel"]["counts"] == [3938, 1621, 1424, 1164, 913]
            and sorted(d["anomalies"].keys()) == ["2026-09-19", "2026-09-28", "2026-10-07"]
        )
        report("default_metrics_exact_values", ok, f"activated={k['activated_users']}, funnel={d['funnel']['counts']}, anomalies={sorted(d['anomalies'].keys())}")
    else:
        report("default_metrics_exact_values", False, err[:200])

    # 5. Scoped filter exact checks
    rc, out, _ = run_py("scripts/verify_metrics.py", ["--channel", "Organic", "--team-size", "1-5"])
    if rc == 0:
        d = json.loads(out)
        ok = (d["scoped_event_count"] == 1430 and d["kpi"]["activated_users"] == 119
              and d["funnel"]["counts"] == [347, 230, 203, 157, 119])
        report("cross_filter_organic_1_5", ok, f"scoped={d['scoped_event_count']}, activated={d['kpi']['activated_users']}")
    else:
        report("cross_filter_organic_1_5", False)

    # 6. Node parity (optional if node absent)
    node_bin = shutil.which("node")
    if args.skip_node:
        report("node_python_16_case_parity", None, "skipped via --skip-node")
    elif node_bin:
        proc = subprocess.run([node_bin, str(ROOT / "scripts/node_parity.mjs")], capture_output=True, text=True, timeout=120)
        ok_lines = [ln for ln in proc.stdout.splitlines() if ln.startswith("PASS |")]
        report("node_python_16_case_parity", proc.returncode == 0 and len(ok_lines) == 16, f"pass_cases={len(ok_lines)}/16")
    else:
        report("node_python_16_case_parity", None, "node binary not found; precomputed report in evidence/node_parity_results.json")

    # 7. Manifest write or verify
    manifest = ROOT / "MANIFEST.sha256"
    if args.write_manifest:
        lines = [f"{sha256_file(p)}  {rel}" for rel, p in iter_manifest_files()]
        manifest.write_text("\n".join(lines) + "\n", encoding="utf-8")
        report("manifest_written", True, f"{len(lines)} entries")

    if manifest.exists() and not args.write_manifest:
        bad = []
        count = 0
        for line in manifest.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            count += 1
            digest, rel = line.split("  ", 1)
            fp = ROOT / rel
            if not fp.is_file() or sha256_file(fp) != digest:
                bad.append(rel)
        report("manifest_sha256_integrity", not bad, f"{count} files verified" if not bad else f"mismatch: {bad}")

    n_fail = sum(1 for _, ok in results if ok is False)
    n_skip = sum(1 for _, ok in results if ok is None)
    print(f"\nSUMMARY: {len(results) - n_fail - n_skip} passed, {n_skip} skipped, {n_fail} failed")
    if n_fail == 0:
        print("ALL CHECKS PASSED")
        sys.exit(0)
    else:
        print("SOME CHECKS FAILED")
        sys.exit(1)


if __name__ == "__main__":
    main()
