# 验收评分标准（Acceptance Rubric）— FlowDesk 用户行为数据看板

> 本题四件套之【第 4 部分：Rubric】。
> 判定方式统一为 **是（Yes）/ 否（No）** 二元判定，不设模糊主观分。
> 每条给出：前置条件、操作步骤、写死的期望结果（具体数值或字符串）、判定方式（自动脚本 / 人工浏览器 / 文件检查）。
> 自动检查总入口：在交付包根目录执行 `python3 scripts/verify_all.py`（纯 Python 标准库；若本机装有 Node.js 会额外执行 16 组 Python/JS 交叉一致性校验）。

## 一、视觉类验收（Visual，共 8 条）

| 编号 | 对应需求 | 前置条件与操作步骤 | 期望结果（达标条件） | 是/否判定方式 |
|---|---|---|---|---|
| V-01 | R1 / visual_style §1 | 在交付包根目录运行 `python3 -m http.server 8080 -d reference/app`，用 Chrome 打开 `http://localhost:8080/`，窗口调至 **1440×900**，首屏不滚动截图 | 首屏从左到右依次为：顶部标题与筛选条 → **4 张等宽 KPI 卡同一行排列**（间距相等、卡片高度约 112px）→ 第二行**左侧漏斗 + 右侧留存热力矩阵**（漏斗卡宽约占内容区 5/12、热力卡约占 7/12）→ 下方全宽趋势图卡片。可参考 `evidence/dashboard_1440x900.png` 与 `inputs/design/reference_mock.png` | 人工核对首屏截图，布局与间距相符则为 **是** |
| V-02 | visual_style §1、§4 | 浏览器窗口宽度分别调至 **1440px** 与 **1280px**，检查横向滚动条与筛选面板 | 两种宽度下 `document.documentElement.scrollWidth <= window.innerWidth`（无横向滚动）；筛选控件不遮挡 KPI、漏斗、热力矩阵或趋势图 | 自动：`evidence/chrome_uitest_report.json` 与 `chrome_1280_check.json` 中 `base_checks.no_horizontal_scroll == true`；或人工 DevTools Console 输入上述表达式 |
| V-03 | visual_style §2 | 检查 4 张 KPI 卡文字颜色与背景对比度 | KPI 数值颜色 `#172033`、次级说明文字不低于 `#475569`；最浅文字对白底对比度 **≥ 4.5:1**（实测约 7.58:1） | 自动：`base_checks.kpi_min_text_contrast >= 4.5`；或人工 DevTools 检查 computed color |
| V-04 | R1.2 / visual_style §3 | 默认全量状态观察左侧漏斗 5 条水平条 | 每行清晰展示：步骤名、**实心蓝色水平条（主色 `#1D4ED8`，条形宽度按占首步 3,938 的比例缩放，非空白轨道）**、右侧人数、逐级转化率与流失人数（首步流失显示 `—`） | 人工核对 `evidence/dashboard_fullpage.png`：第 1 步满宽蓝条，第 2–5 步条长依次递减且蓝色实心可见 |
| V-05 | R1.3 / visual_style §2 | 观察留存热力矩阵色阶与 D7 列 | 5 个注册周行 × D1–D7 共 7 列；颜色按留存率由浅蓝 `#EFF6FF` 递增至深蓝 `#1E3A8A`；深格（`rate >= 0.45`）文字为白色、浅格文字为深色；**D7 列外框加粗高亮**；鼠标悬停任一格出现 `留存人数/总人数`（如 `77/330` 之类分子/分母提示） | 人工浏览器悬停检查 + 截图核对 |
| V-06 | R3.1 / visual_style §3 | 默认 `view_landing` 趋势图观察异常点 | 折线有网格线与坐标刻度；`2026-09-19`、`2026-09-28` 用**异常波峰红圆点（`#B91C1C`）**标记，`2026-10-07` 用**异常低谷橙圆点（`#B45309`）**标记；下方异常摘要胶囊列出 3 个日期、当日值与基线 | 人工核对 `evidence/dashboard_fullpage.png` |
| V-07 | R3.2 / visual_style §3 | 点击 `2026-09-19` 异常点（或直接访问 `http://localhost:8080/?drawer_date=2026-09-19`） | 右侧滑出宽 **380px** 的下钻抽屉，抽屉外背景有半透明遮罩；抽屉内完整显示当日数值 369、基线 93、偏离幅度、渠道构成条形、团队规模构成、Top campaign 表格和归因分析文字，文字不溢出抽屉边界 | 人工核对 `evidence/dashboard_drawer_open.png` |
| V-08 | 离线合规 / R3 §3 | 打开 Chrome DevTools → Network 面板，刷新页面并执行全部点击/筛选/抽屉操作 | **没有任何外部网络请求**（无境外 CDN、无外部字体、无第三方图表库请求）；所有请求均来自本地 `localhost`（仅 `index.html`、`styles.css`、`js/app.js`、`js/metrics.js`、`data/events_raw.csv`） | 人工 DevTools Network 面板核对请求域名全部为 `localhost:8080` |

## 二、功能类验收（Functional，共 10 条）

自动执行方式（可选一键复核）：在 `reference/app/` 目录启动本地 HTTP 服务后，用支持 `--dump-dom` 的 Chromium/Chrome 访问 `http://localhost:8080/?uitest=1` 并提取 `<pre id="autotest-json">` JSON。参考成品已跑通结果保存在 `evidence/chrome_uitest_report.json`（`all_pass: true`，9/9 通过）。

| 编号 | 对应需求 | 前置条件与操作步骤 | 期望结果（达标条件） | 是/否判定方式 |
|---|---|---|---|---|
| F-01 | R2.1 / §3 | 干净环境无 `node_modules`、不执行 `npm install`，在根目录运行 `python3 -m http.server 8080 -d reference/app` 并访问首页 | 页面成功加载，无“数据加载失败”报错横幅；首屏 KPI 正常渲染；浏览器直接双击 `index.html`（`file://`）时页面给出明确中文提示引导使用本地 HTTP 服务而非白屏报错 | 人工操作 |
| F-02 | R2.2 | 在“获客渠道”下拉框选择 `Organic` | 4 张 KPI、5 步漏斗、留存热力矩阵、趋势图同步刷新；KPI 激活用户变为 **293**，激活转化率 **57.8%**（293/507），第 7 日留存 **23.9%**（121/507），人均核心动作 **3.01**；顶部保留事件数变为 **3,321**；地址栏 URL 变为含 `channel=Organic` 且不整页刷新 | 自动（浏览器自测 T2）或人工核对 `evidence/dashboard_organic_filter.png` |
| F-03 | R2.2 | 在 F-02 基础上，将“团队规模”选为 `1-5` | 交叉筛选生效：URL 同时含 `channel=Organic` 与 `team_size=1-5`；KPI 激活用户变为 **119**，注册分母 **236**，激活率 **50.4%**；漏斗 5 步人数依次为 **347 / 230 / 203 / 157 / 119** | 自动（浏览器自测 T3）或人工核对 |
| F-04 | R2.2 | 点击漏斗上方任意日期/指标切换后再点击“重置筛选”，或在设置筛选后访问 `?channel=Email` 再执行浏览器后退（Back） | 点“重置筛选”后恢复全量默认（渠道全部、规模全部、日期 `2026-09-07` 至 `2026-10-18`）；`popstate`（浏览器前进/后退）后筛选器控件值、URL 参数与 KPI 数值同步恢复 | 自动（浏览器自测 T7 验证 `?channel=Email` popstate 恢复） |
| F-05 | R2.3 | 在默认未筛选状态下点击“导出 CSV”（或调用导出逻辑核对行数） | 下载文件名以 `.csv` 结尾；CSV 首行为原始 8 列表头（`event_id,user_id,team_size_band,channel,utm_source,event_name,event_time,properties` 或一致字段序），数据行数 = **11,765**，与页面“当前筛选保留事件数 11,765 行”严格一致；导出内容中的 `utm_source` 不含 `tw`/`g` 简写 | 自动：`base_checks.export_rows_match_scoped == true`（实测 11,765 行数据 + 1 行表头） |
| F-06 | R2.3 | 切换到 `Organic` + `1-5` 交叉筛选后导出 CSV | 导出 CSV 的数据行数恰好等于页面状态栏显示的当前保留事件数 **1,430** 行，不多不少 | 自动：用 `scripts/verify_metrics.py --channel Organic --team-size 1-5` 核对 `scoped_event_count == 1430`，或浏览器人工导出数行数 |
| F-07 | R3.3 | 默认状态点击漏斗第 3 步「创建团队」，再点击第 4 步，最后点“清除选择”（或再次点击已选第 4 步） | 点击第 3 步：第 3 行出现高亮边框与浅蓝底、其余步骤降低不透明度；下方出现“已选步骤 3「创建团队」成员明细”，顶部总人数 **1424**（与漏斗第 3 步人数完全一致），表格展示匿名 ID、渠道、规模、注册日期、7 日核心动作 5 列。切换第 4 步总人数变为 **1164**；清除选择后恢复未选中提示 | 自动（浏览器自测 T4 验证选中行数=1 且成员总数=漏斗步骤人数）或人工核对 `evidence/dashboard_funnel_step3.png` |
| F-08 | R3.1 / R3.2 | 在默认 `view_landing` 下点击趋势折线上 `2026-09-28` 的红色异常圆点 | 打开右侧抽屉，标题含 `2026-09-28`，当日数值 **315**、前 7 日均值 **93**；渠道构成第一名为 `Paid Search`（267 条）；Top campaign 第一名含 `sem_push_sep28`（250 条） | 人工点击异常圆点核对（与 `?drawer_date=2026-09-28` 渲染一致） |
| F-09 | R3.2 | 在抽屉打开状态下，依次测试：① 按键盘 `Escape`；② 重新打开后点击右上角“关闭”按钮；③ 重新打开后点击抽屉外灰色遮罩层 | 三种方式均能关闭抽屉，抽屉从可交互 DOM 状态恢复隐藏（无残留遮罩阻挡页面点击） | 自动（浏览器自测 T5、T6 分别覆盖 Esc、关闭按钮、遮罩三种关闭路径且全部通过） |
| F-10 | R3.1 / R3.4 | ① 点击趋势图右上角“注册数”按钮；② 在日期框输入起始 `2026-10-15`、结束 `2026-09-10`（起始晚于结束触发零样本） | ① URL 增加 `metric=sign_up`，折线刷新且异常判定规则仍生效；② 页面**不抛任何 JS 异常**，4 个 KPI 分别显示 **`0`、`0.0%`、`0.0%`、`0.00`**，漏斗 5 步人数全为 0，热力矩阵与趋势区显示包含“当前筛选无数据”的提示，CSV 导出仅含 1 行表头（0 条数据行） | 自动（浏览器自测 T9 全项断言通过） |

## 三、定量类验收（Quantitative，共 8 条）

所有数值均可用纯 Python 标准库脚本独立复算：
```bash
python3 scripts/verify_metrics.py --self-test
python3 scripts/verify_metrics.py
python3 scripts/verify_metrics.py --channel Organic --team-size 1-5
```

| 编号 | 定量核验项 | 精确期望结果（写死数值） | 是/否判定方式 |
|---|---|---|---|
| Q-01 | 原始数据规模与清洗统计 | `events_raw.csv` 原始数据行数 = **12,000**（不含表头）；按 `event_id` 去重后保留 **11,765** 行；剔除重复 **235** 行（1.96%）；非 UTC 偏移时间行数 = **364**；`inputs/data/events_raw.csv` 与 `reference/app/data/events_raw.csv` **SHA-256 完全相同** | 自动：`verify_all.py` 比对文件哈希与 `cleaning` 四字段 |
| Q-02 | 默认未筛选 4 个 KPI 精确值 | `activated_users = 913`，`signups_total = 1650`；`activation_rate = 913/1650 = 0.553333...`（页面显示 `55.3%`）；`d7_retention_rate = 350/1650 = 0.212121...`（页面显示 `21.2%`）；`avg_core_actions = 2.96823658...`（页面显示 `2.97`） | 自动：Python 脚本与 `chrome_uitest_report` 对照（容差 1e-9） |
| Q-03 | 默认未筛选 5 步漏斗人数与流失 | 顺序漏斗 5 步人数数组严格等于 **`[3938, 1621, 1424, 1164, 913]`**；第 2–5 步流失人数依次为 **`[2317, 197, 260, 251]`**；首步流失显示 `—` | 自动：`verify_metrics.py` 输出 `funnel.counts` 与 `funnel.dropoffs` |
| Q-04 | 漏斗成员计数与步骤人数恒等 | 对任意筛选与任意 `k ∈ {1..5}`，`user_records` 中 `reached_step >= k` 的用户数恒等于 `funnel.counts[k-1]`（例如默认第 3 步均为 **1,424**） | 自动：`verify_metrics.py --self-test` 包含该恒等式断言 |
| Q-05 | 7 日留存口径与无右删失 | 默认 5 个注册周 cohort（`2026-09-07`、`09-14`、`09-21`、`09-28`、`10-05`）每行样本量均为 **330**，合计 **1,650**；D7 留存人数合计 **350**；D7 各周留存率显示约为 **23.3% / 22.1% / 18.8% / 19.7% / 22.1%** | 自动核对 `heatmap` 各行 `size` 与 `retained_counts[6]`，并人工比对页面显示 |
| Q-06 | 默认 `view_landing` 异常检测唯一解 | 异常日期键集合**恰好**为 **`["2026-09-19", "2026-09-28", "2026-10-07"]`**，无第 4 个异常；对应 `(value, baseline)` 分别为 `(369, 93.0)`、`(315, 93.0)`、`(27, 92.0)`；`deviation_ratio` 分别约为 `2.9677`、`2.3871`、`-0.7065` | 自动：`verify_metrics.py` 输出 `anomalies` 字典键与数值精确比对 |
| Q-07 | 筛选与日期窗口定量一致性 | ① `channel=Organic`：`scoped_event_count=3321`，漏斗 `[851, 501, 456, 375, 293]`，激活率 293/507；② `Organic + 1-5`：`scoped_event_count=1430`，漏斗 `[347, 230, 203, 157, 119]`；③ 日期缩至前 7 天 `2026-09-07`~`2026-09-13`：`scoped_event_count=1912`，漏斗 `[568, 330, 290, 239, 173]`，异常集合为**空**（前 7 天基线期不标异常） | 自动：运行对应参数 `verify_metrics.py` 核对输出 |
| Q-08 | 前端 JS 指标与独立 Python 基准跨语言一致性 | 在 **16 组筛选/指标组合**（含各渠道、各规模、交叉组合、日期段、前 7 天窗口、切换 `sign_up`/`first_core_action` 指标等）下，浏览器端 `metrics.js` 计算结果与 `verify_metrics.py` 输出在 `cleaning`、`kpi`、`funnel`、`heatmap`、`trend`、`anomalies`、`scoped_event_count`、`user_records` 全字段上数值差 **< 1e-9**，对象键集合完全一致 | 自动：本机有 Node.js 时运行 `node scripts/node_parity.mjs`，16/16 PASS（参考结果见 `evidence/node_parity_results.json`） |

## 四、交付包完整性与平台验收对照

### 4.1 一键自动校验（`scripts/verify_all.py`）
脚本自动核验：四件套目录齐全且非空、两份 CSV 哈希一致、`verify_metrics.py --self-test` 通过、默认/筛选关键指标精确匹配、Node 跨语言一致性（有 Node 时）、`MANIFEST.sha256` 文件哈希完整性。全部通过时退出码为 `0`。

### 4.2 对应 ClawHunt 订单 #10806 的 5 条验收标准
1. **“原始需求、输入素材、参考成品、rubric 四部分齐全，放一个目录/仓库”** → `brief/brief.md`、`inputs/`、`reference/`、`rubric/` 四个目录同处一个仓库根目录，附 `README.md` 索引。
2. **“参考成品能在干净环境启动运行，与原始需求逐条对应，达可交付水准”** → 零依赖纯静态前端，`python3 -m http.server 8080 -d reference/app` 即可运行；`README.md` 提供 `R1.1–R3.4` 逐条追溯表与真实运行记录 `evidence/clean_run_log.md`。
3. **“rubric 对视觉、功能、定量结果各有可判定（是/否）的达标条件”** → 本文件第一、二、三章共 **26 条**全部是/否判据，定量判据全部写死具体数值。
4. **“附素材来源与授权说明（覆盖训练并允许改写）”** → 根目录 `SOURCES_AND_LICENSE.md`：全素材 CC0-1.0，明确允许 AI 训练、评测与任意改写，零真实个人信息、零第三方版权素材、零凭证。
5. **“属指定场景与题型，不与其他单重复”** → 本题属 **B1 Visual Coding 数据看板 · 用户行为 · 中等** 场景；题目围绕虚构 B2B SaaS「FlowDesk 团队空间」的 5 步激活漏斗、首触点渠道归因与异常波峰下钻原创设计，独立生成数据与参考图，不套用其他题目素材。
