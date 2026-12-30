# FlowDesk「团队空间」行为数据字典与清洗口径（data_dictionary.md）

- 数据文件：`inputs/data/events_raw.csv`（参考成品内副本：`reference/app/data/events_raw.csv`，两文件 SHA-256 完全一致）
- 生成方式：完全由 `scripts/generate_data.py` 用固定随机种子 **`20261229`** 合成，不来自任何真实用户或真实生产系统。
- 总行数：**12,000 行原始事件**（不含表头）；时间窗口（UTC 自然日）：**2026-09-07 至 2026-10-18**，共 **42 天**。

## 1. 字段说明

| 字段 | 类型 | 合法取值 / 格式 | 说明 |
|---|---|---|---|
| `event_id` | string | `ev_xxxxxx` | 事件唯一标识。原始数据刻意注入 **235 条重复 `event_id` 行**（重复率 1.96%） |
| `user_id` | string | `u_00001`–`u_01650`（注册用户）/ `anon_...`（未注册匿名访客） | 匿名合成 ID，不含任何真实用户标识 |
| `team_size_band` | enum | `1-5` / `6-20` / `21+` | 团队规模分带 |
| `channel` | enum | `Organic` / `Paid Search` / `Referral` / `Social` / `Email` | 一级获客渠道 |
| `utm_source` | string | `google`/`g`、`tw`/`twitter`、`partner_blog`、`newsletter` 等 | 二级来源。**含 UTM 别名：`tw` 与 `g` 混用** |
| `event_name` | enum | `view_landing` / `sign_up` / `create_team` / `invite_member` / `first_core_action` / `core_action` | 6 类行为事件，定义见第 3 节 |
| `event_time` | ISO 8601 string | 多数为 `...Z`，约 **364 行（3.03%）** 为 `+08:00` 或 `-05:00` 时区偏移格式 | 偏移字符串代表真实 UTC 时刻，仅书写本地时间不同 |
| `props_json` | JSON string | `{"utm_medium":..., "campaign":..., "surface":"web"}` | 事件附加属性；`campaign` 字段提供活动/异常归因线索 |

## 2. 标准清洗规则（Python 基准与前端 JS 必须严格一致）

1. **时间解析与归一化**：将所有 `event_time` 解析为 UTC epoch 毫秒整数（`ts_ms`），所有跨步骤先后比较与“UTC 日期”归属均基于 UTC 时刻，禁止直接比较原始字符串。本地偏移写法（如 `2026-09-07T16:00:00+08:00`）与 `2026-09-07T08:00:00Z` 归一化后 `ts_ms` 相等。
2. **`utm_source` 归一化**：去首尾空格并转小写后，应用别名映射表：`{"tw": "twitter", "g": "google"}`，其余保持不变。
3. **去重规则**：按 `(ts_ms, 原始行号)` 升序排序后遍历，`event_id` 首次出现保留，后续重复 `event_id` 丢弃。清洗指标满足恒等式：
   `raw_row_count(12000) - clean_row_count(11765) = duplicate_rows_removed(235)`。
4. **分群归属（用户首触点归因）**：在应用筛选后的时间范围内，每个 `user_id` 的归属渠道 `channel` 与团队规模 `team_size_band` 取其**最早一条事件的属性**（同一毫秒并列按 `event_id` 字典序）。渠道筛选或团队规模筛选作用于**用户归属属性**，保留该用户全部匹配事件，保证跨事件口径统一。

## 3. 事件定义与业务指标公式

| 事件 | 中文含义 | 备注 |
|---|---|---|
| `view_landing` | 访问落地页 | 漏斗第 1 步 |
| `sign_up` | 注册账号 | 漏斗第 2 步；`signups_total` 统计有规范 `sign_up` 事件的用户数 |
| `create_team` | 创建团队 | 漏斗第 3 步 |
| `invite_member` | 邀请成员 | 漏斗第 4 步 |
| `first_core_action` | 首次核心协作 | 漏斗第 5 步目标事件 |
| `core_action` | 核心协作动作（复用/持续使用） | 用于留存与核心动作频次统计 |

### 漏斗顺序匹配口径
对每个用户的事件按 `(ts_ms, event_id)` 升序贪心顺序匹配五步：`view_landing → sign_up → create_team → invite_member → first_core_action`，每步时间戳 `ts_ms >= 上一步 ts_ms`。第 5 步额外要求：**`0 <= first_core_action.ts_ms - sign_up.ts_ms <= 7 * 24 * 3600 * 1000`（注册后 7 天内，含第 7 天整点）**。超出 7 天窗口完成的 `first_core_action` 不计入激活（已在自测中用例覆盖 `7d+1s` 拒绝边界）。

- `funnel_counts[0..4]`：顺序匹配到达各步的人数。
- `step_rates[i]`：逐级转化率，`i=0` 为 1，`i>0` 为 `counts[i] / counts[i-1]`（分母为 0 时记 0）。
- `dropoffs[i]`：`i>0` 为 `counts[i-1] - counts[i]`。

### 4 个核心 KPI 公式
1. **总激活用户数（`activated_users`）**：完成上述全部 5 步顺序匹配的用户数（全量默认 = **913**）。
2. **整体激活转化率（`activation_rate`）**：`activated_users / signups_total`（默认 = `913 / 1650 = 55.33%`）。
   - 口径说明：`signups_total` 是拥有规范注册事件的用户数（默认 **1,650**）；漏斗第 2 步 `funnel_counts[1]` 要求同用户前置有 `view_landing`（默认 **1,621**）。两者差值 **29 人**恰好对应 2026-10-07 埋点故障日前置落地页被丢弃的注册用户（真实埋点缺失特征，详见第 5 节）。
3. **第 7 日留存率（`d7_retention_rate`）**：按注册 UTC 日所属自然周（周一为周首）分 5 个注册周 cohort（`2026-09-07`、`2026-09-14`、`2026-09-21`、`2026-09-28`、`2026-10-05`）。对某 cohort 用户，在 `signup_utc_date + 7 天` 当天有 ≥1 条核心事件（`core_action` 或 `first_core_action`）记为第 7 日留存。总指标 = 各 cohort 第 7 日留存人数之和 ÷ 各 cohort 注册人数之和（人数加权，默认 `350 / 1650 = 21.21%`）。
   - 热力矩阵每格 = 该注册周 cohort 在第 `d` 天（`d = 1..7`，UTC 日期等于 `signup_date + d`）有核心事件的人数 ÷ 该 cohort 总人数。
   - 无右删失：所有注册用户最晚注册日为第 34 天（2026-10-11），其第 7 天（第 41 天，2026-10-18）完整落在 42 天数据窗口内。
4. **人均核心动作次数（`avg_core_actions`，7 日窗口内）**：对已激活用户，统计其注册时刻起 7 天窗口 `[t_sign, t_sign + 7*86400000]` 内 `event_name ∈ {first_core_action, core_action}` 的事件总数，除以激活用户数（默认约 **2.97** 次）。

### 筛选后的清洗事件集与导出
页面“导出 CSV”导出的数据 = **完成去重、UTM 归一化，并经过当前用户归属筛选（渠道/团队规模）与日期范围过滤后的保留事件明细**（表头与原始 CSV 一致，行数等于页面显示的“当前筛选保留事件数 `clean_scoped_rows`”）。

## 4. 日趋势与异常判定口径

- 趋势指标可切换：`view_landing`（默认）/ `sign_up` / `first_core_action`，取当前筛选后事件集中对应事件按 UTC 日期计数。
- 异常判定：从第 8 天（下标 `i >= 7`）起，基线 = 前 7 天均值 `baseline = mean(values[i-7:i])`；当 `baseline > 0` 且 **`value > baseline * 1.6`（波峰）或 `value < baseline * 0.6`（低谷）** 时标记为异常。前 7 天不判异常。`deviation_ratio` 输出时使用保留 4 位小数后的 `baseline` 计算。
- 切换指标的预期分布差异（非 bug）：全量 `view_landing` 恰有第 5 节列出的 3 个异常日；切换为 `sign_up` 时，因最后一批注册用户最晚注册日为 `2026-10-11`（见第 3 节无右删失说明），`2026-10-12` 至 `2026-10-18` 自然日注册数为 0，按上述同一公式会被判为连续低谷；`first_core_action` 同理在 `2026-10-13` 至 `2026-10-18` 出现自然回落低谷。这验证了异常判定规则对任意指标一致生效。

## 5. 预置异常与线索（可通过点击趋势图异常点复现）

在全量未筛选、`view_landing` 指标下，恰有 **3 个异常日期**：

| 异常日期 (UTC) | 当日值 vs 前7日均值 | 类型 | 数据内可观测线索（下钻抽屉可见） | 业务解释（合成设定） |
|---|---|---|---|---|
| **2026-09-19** | 369 vs 93（约 +296%） | 波峰 | `top_campaigns` 中 `kol_launch_sep19` 占 **320** 条；渠道构成 `Social` 占 **326** 条；规模以 `1-5` 为主；UTM 含 `tw`/`twitter` 归一化 | KOL 测评帖在社交平台集中引流 |
| **2026-09-28** | 315 vs 93（约 +238%） | 波峰 | `top_campaigns` 中 `sem_push_sep28` 占 **250** 条；渠道构成 `Paid Search` 占 **267** 条；规模以 `6-20` 为主 | 付费搜索渠道 SEM 加投放量 |
| **2026-10-07** | 27 vs 92（约 -71%） | 低谷 | 全渠道同时下跌、无活动投放标记；`signups_total` 与顺序漏斗第 2 步出现 29 人缺口 | 落地页埋点上报维护/丢包导致采集低谷（合成设定） |

## 6. 合成数据合规声明

所有记录由脚本原创算法生成，不含真实个人信息、真实生产日志、第三方版权数据或任何凭证。授权见根目录 `SOURCES_AND_LICENSE.md`（CC0-1.0）。
