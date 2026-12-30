# 干净环境启动与复跑验证记录（clean_run_log.md）

- 验证时间：2026-12-29 17:09:17（本机本地时间）
- 干净目录：`/tmp/ch_clean_test_10806/flowdesk_user_behavior_10806`（全新复制，不含 `__pycache__`、不含 git 缓存，未安装任何第三方包）

## 1. 本地静态服务器启动验证（命令：`python3 -m http.server 8915 --bind 127.0.0.1 -d reference/app`）
- 首页 HTTP 200 且包含 FlowDesk 标题：`True`；CSV 可下载且含表头共 12,001 行：`True`
- 临时验证服务器已在脚本 `finally` 中关闭（未留后台进程）。

## 命令 `python3 scripts/verify_metrics.py --self-test`
- 退出码：`0`
## 命令 `python3 scripts/verify_metrics.py --channel Organic --team-size 1-5`
- 退出码：`0`
## 命令 `node scripts/node_parity.mjs`
- 退出码：`0`
## Chrome 无头浏览器 1440×900 交互自测（`?uitest=1`）
- 测试套件 `all_pass` = `True`，通过项 = `9/9`
- 干净目录 Chrome 自测原始 JSON 另存为 `evidence/clean_chrome_uitest_report.json`。

## 结论
干净目录下静态服务启动、Python 指标自测、Node 16 组跨语言一致性、Chrome 9 项交互测试全部通过。

## 干净目录 `verify_all.py` 总校验最终结果
```text
[PASS] four_part_structure_complete — 14 required files checked
[PASS] csv_identical_and_12000_rows — identical=True, data_rows=12000
[PASS] verify_metrics_self_test — SELF-TEST PASSED: dedupe, timezone equivalence, UTM alias, 7-day activation boundary
[PASS] default_metrics_exact_values — activated=913, funnel=[3938, 1621, 1424, 1164, 913], anomalies=['2026-09-19', '2026-09-28', '2026-10-07']
[PASS] cross_filter_organic_1_5 — scoped=1430, activated=119
[PASS] node_python_16_case_parity — pass_cases=16/16
[PASS] manifest_sha256_integrity — 29 files verified

SUMMARY: 7 passed, 0 skipped, 0 failed
ALL CHECKS PASSED
```
