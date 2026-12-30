# Rubric 评分与复核操作指南（Scoring Guide）

本指南说明如何对 `acceptance_rubric.md` 中的 26 条二元判据（8 视觉 V-*、10 功能 F-*、8 定量 Q-*）进行复核，并给出通过标准。

## 1. 复核环境准备

- 最低要求：Python 3.8+（只用标准库）、任一现代浏览器（推荐 Chrome / Edge / Chromium）。
- 可选增强：Node.js 18+（用于 Q-08 跨语言 16 组深度一致性复核）。
- 无需联网安装任何依赖，无需 `pip install` 或 `npm install`。

## 2. 第一步：自动核验（约 5–15 秒）

在交付包根目录运行：

```bash
python3 scripts/verify_all.py
```

- 输出末尾出现 `ALL CHECKS PASSED` 且退出码为 `0`：说明目录完整性、CSV 哈希一致性、Python 自测（含 7 天整边界、7 天+1 秒拒绝边界、漏斗成员恒等式）、默认与多组筛选精确指标、跨语言一致性（如有 Node）、`MANIFEST.sha256` 哈希清单**全部通过**。
- 若评测机没有 Node.js，脚本会将 Node 交叉一致性标为 `SKIP` 而不判失败；如需严格跑满 Q-08，可安装 Node 或查看随附的实测报告 `evidence/node_parity_results.json`（16/16 PASS）。

可选复核独立校验脚本自测：

```bash
python3 scripts/verify_metrics.py --self-test
```

## 3. 第二步：浏览器交互复核（约 5 分钟）

在交付包根目录启动静态服务器：

```bash
python3 -m http.server 8080 -d reference/app
```

打开 `http://localhost:8080/`：

1. **自动化交互套件（一次跑完 F-02/03/04/05/07/09/10）**
   用命令行调用 Chrome/Chromium 无头模式：
   ```bash
   chrome --headless=new --disable-gpu --window-size=1440,900 \
     --virtual-time-budget=8000 --dump-dom \
     "http://localhost:8080/?uitest=1" > /tmp/dom.html
   ```
   从 `/tmp/dom.html` 中提取 `<pre id="autotest-json">...</pre>` 内的 JSON，检查 `"all_pass": true` 且 9 个测试项 `"pass"` 均为 `true`，`base_checks.no_horizontal_scroll`、`base_checks.export_rows_match_scoped` 均为 `true`。
   随包已附参考成品在 Chrome 实测的 `evidence/chrome_uitest_report.json`（9/9 通过）供比对。

2. **人工核对视觉与下钻细节（V-01 ~ V-08，以及 F-08）**
   - 直接打开以下带参数 URL 可快速定位到特定界面状态（这是参考成品内置的只读视图参数，不改变业务口径）：
     - 默认全量：`http://localhost:8080/`
     - Organic 筛选：`http://localhost:8080/?channel=Organic`
     - 漏斗第 3 步高亮与成员明细：`http://localhost:8080/?step=3`
     - 直接打开指定日期下钻抽屉：`http://localhost:8080/?drawer_date=2026-09-19`
   - 逐条对照 `acceptance_rubric.md` 视觉类表格打“是/否”即可。

## 4. 通过标准与记录方式

- **验收通过条件**：26 条判据全部为 **是（Yes）**，无一条 **否（No）**。
- 若出现 **否**：记录判据编号（如 `F-06`）、复现操作步骤、实际观测值与期望值差异，即可定位修复；定量类问题优先运行 `scripts/verify_metrics.py` 对比期望 JSON。
