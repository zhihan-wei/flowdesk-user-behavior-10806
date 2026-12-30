# FlowDesk「团队空间」用户行为数据看板 · B1 Visual Coding 完整题包（#01859 / 中等）

本仓库是一道完整的 **B1 Visual Coding 数据看板 · 用户行为 · 中等** 题目四件套，包含原始需求、输入素材、可运行参考成品与可二元判定的验收 Rubric。所有业务、品牌、用户与指标均为原创合成设定，采用 **CC0-1.0** 授权（覆盖 AI 模型训练、评测与任意改写加工）。

## 一、四件套目录导览

| 部分 | 路径 | 内容说明 |
|---|---|---|
| ① 原始需求 | `brief/brief.md` | 模拟客户三轮演进委托简报（R1 → R2 → R3），含需求编号 `R1.1`–`R3.4`、术语定义与交付约束 |
| ② 输入素材 | `inputs/` | `data/events_raw.csv`（12,000 行原始含噪事件）、`data/data_dictionary.md`（字段与口径公式）、`design/reference_mock.png`（1440×900 布局参考图）、`docs/visual_style.md`（栅格/色板/对比度/SVG 规范） |
| ③ 参考成品 | `reference/` | 零依赖纯静态可交互网页看板（HTML + CSS + 原生 ES Module JS + 原生 SVG），启动与文件说明见 `reference/README.md` |
| ④ 验收 Rubric | `rubric/` | `acceptance_rubric.md`（视觉 8 条 + 功能 10 条 + 定量 8 条，共 26 条是/否判据）、`scoring_guide.md`（复核操作指南） |
| 共享校验脚本 | `scripts/` | `generate_data.py`（固定种子数据生成器）、`verify_metrics.py`（纯标准库独立指标基准与自测）、`node_parity.mjs`（16 组 JS/Python 跨语言一致性）、`verify_all.py`（一键总校验）、`make_mock.py`（参考图生成脚本） |
| 实测证据 | `evidence/` | Chrome 9 项交互测试报告、1280px 布局检查、16 组 Node 一致性报告、真实浏览器渲染截图、干净目录复跑日志 |
| 合规与完整性 | `SOURCES_AND_LICENSE.md`、`MANIFEST.sha256` | 逐文件素材来源与 CC0-1.0 授权声明；全文件 SHA-256 完整性清单 |

## 二、快速启动参考成品

在交付包根目录执行：

```bash
python3 -m http.server 8080 -d reference/app
```

浏览器打开 `http://localhost:8080/` 即可使用（无需 `npm install`、无需后端、无需联网、无任何 CDN 请求）。

## 三、一键校验命令

```bash
# 1. 一键核验四件套、CSV 哈希、独立指标基准、自测、Node 交叉一致性（如有 Node）及 MANIFEST 哈希
python3 scripts/verify_all.py

# 2. 单独查看默认指标 JSON
python3 scripts/verify_metrics.py

# 3. 单独运行校验脚本内置边界自测
python3 scripts/verify_metrics.py --self-test

# 4. 运行 16 组前端指标模块与 Python 基准交叉一致性（需本机装有 node）
node scripts/node_parity.mjs
```

默认全量核心结果（可作为快速对照锚点）：
- 清洗：原始 **12,000** 行 → 去重后 **11,765** 行（剔除重复 **235** 行，非 UTC 偏移归一 **364** 行）。
- KPI：激活用户 **913** / 注册 **1,650**，激活率 **55.3%**，第 7 日留存率 **21.2%**（350 人），人均核心动作 **2.97**。
- 5 步漏斗人数：**`[3938, 1621, 1424, 1164, 913]`**。
- 默认 `view_landing` 异常日期：**`2026-09-19`（369 vs 基线 93，波峰）**、**`2026-09-28`（315 vs 93，波峰）**、**`2026-10-07`（27 vs 92，低谷）**。

## 四、需求追溯对照表（R1.1–R3.4 → 模块/代码 → 验证方式）

| 需求编号 | 需求摘要 | 页面模块与代码位置 | 验证方式（Rubric 编号） |
|---|---|---|---|
| **R1.1** | 4 张核心 KPI 卡（激活数、激活率、D7 留存率、人均核心动作），数值精度与分母说明 | `index.html` `#kpi-activated/#kpi-rate/#kpi-d7/#kpi-core`；`js/app.js` `renderKPIs()`；口径公式在 `js/metrics.js` `computeFromClean()` | 自动：`verify_metrics.py` / `Q-02`；视觉：`V-01` |
| **R1.2** | 5 步顺序激活漏斗，人数、占首步比例条形、逐级转化率、流失人数 | `index.html` `#funnel-list`；`js/app.js` `renderFunnel()`；`metrics.js` 贪心顺序匹配 | 自动：`Q-03`、`Q-04`；视觉：条形宽度与 `#1D4ED8` 实心色见 `V-04` |
| **R1.3** | 5 注册周 × D1–D7 留存热力矩阵，D7 列高亮、悬停显示分子分母 | `index.html` `#heatmap-wrap`；`js/app.js` `renderHeatmap()` 与 `heatColor()` | 定量：`Q-05`；视觉与悬停：人工核对 `V-05` |
| **R1.4** | 42 天日趋势折线，默认 `view_landing`，网格线与坐标刻度 | `index.html` `#trend-svg-wrap`；`js/app.js` `renderTrend()` 原生 SVG `<polyline>`/`<path>` 与坐标轴 | 视觉与网络：`V-06`、`V-08`；定量：`Q-08` |
| **R2.1** | 浏览器端加载原始 CSV 完成去重、UTC 归一、`tw/g` UTM 别名归一，底部展示清洗审计行 | `js/metrics.js` `parseCSV()` 与 `cleanEvents()`；`index.html` `#cleaning-audit`；`js/app.js` 清洗审计渲染 | 哈希与清洗四字段自动校验：`Q-01`、`F-01` |
| **R2.2** | 渠道（首触点）、团队规模、起止日期筛选与重置；全部模块联动；URL 参数与 `popstate` 同步 | `js/app.js` `wireEvents()`、`readFiltersFromURL()`、`writeFiltersToURL()`、`renderAll()` | 自动（浏览器自测 T2/T3/T7）：`F-02`、`F-03`、`F-04`；定量：`Q-07` |
| **R2.3** | 导出当前筛选清洗后保留事件 CSV，行数与状态栏保留事件数一致 | `js/metrics.js` `exportScopedCSV()`；`js/app.js` `getExportPayload()` 与 `#btn-export` Blob 下载 | 自动（浏览器自测 `export_rows_match_scoped`）：`F-05`、`F-06` |
| **R3.1** | 三指标切换；前 7 天基线 `>1.6x` 波峰 / `<0.6x` 低谷判定；醒目圆点+图例；默认恰好 3 个异常日 | `index.html` `.metric-btn` 按钮组；`js/app.js` `renderTrend()` 异常圆点与摘要胶囊；`metrics.js` 异常计算 | 定量精确集合：`Q-06`；视觉标记：`V-06`；切换：`F-10` |
| **R3.2** | 点击异常点打开 380px 右侧下钻抽屉（数值/偏离、渠道、规模、Top campaign、归因文字），按钮/遮罩/Esc 三种关闭 | `index.html` `#drawer`、`#drawer-overlay`；`js/app.js` `openDrawer()`、`closeDrawer()` 与键盘监听 | 自动（自测 T5/T6）：`F-09`；内容与数值：`F-08`、`V-07` |
| **R3.3** | 点击漏斗步骤高亮选中态，展示到达该步用户明细表与匹配总数，可切换/取消/清除 | `index.html` `#member-panel`；`js/app.js` `renderMemberPanel()`；`user_records[].reached_step` | 自动（自测 T4）：`F-07`；恒等式：`Q-04` |
| **R3.4** | 零样本/窄窗口边界不抛 JS 异常，KPI 归零，空态提示“当前筛选无数据”，CSV 仅表头 | `js/metrics.js` 空集安全除法；`js/app.js` `renderHeatmap()` / `renderTrend()` 空态分支 | 自动（浏览器自测 T8/T9 严格零样本全断言）：`F-10` |

## 五、素材授权与独立性

- 所有 CSV 数据由 `scripts/generate_data.py`（固定随机种子 `20261229`）原创算法生成；参考图由 `scripts/make_mock.py` 原创绘制；前端与脚本均为本次交付手写原创。
- 统一授权 **CC0-1.0**（公共领域贡献），明确覆盖 AI 模型训练、评测、微调与任意修改改写。详见 `SOURCES_AND_LICENSE.md`。
