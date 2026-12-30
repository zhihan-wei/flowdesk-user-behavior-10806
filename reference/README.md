# 参考成品：FlowDesk 用户行为数据看板（reference/app）

纯静态、零第三方依赖、完全离线可运行的参考实现。所有数据在浏览器端从原始 CSV 实时完成清洗（去重、UTC 归一、UTM 别名归一）与指标计算，不预置写死的 KPI 结果。

## 启动方式（任选其一）

**方式 A：在 `reference/` 目录下启动**
```bash
cd reference
python3 -m http.server 8080 -d app
# 浏览器访问 http://localhost:8080/
```

**方式 B：在交付包根目录启动**
```bash
python3 -m http.server 8080 -d reference/app
# 浏览器访问 http://localhost:8080/
```

> 注意：请通过 HTTP 访问，不要直接双击 `index.html` 用 `file://` 打开（浏览器安全策略会拦截 `fetch` 读取本地 CSV）。若误用 `file://` 打开，页面会显示中文引导提示。

## 文件结构

```
reference/
├── README.md                  # 本说明
└── app/
    ├── index.html             # 页面结构（KPI、漏斗、热力、趋势、抽屉、成员明细）
    ├── styles.css             # 12 列栅格与视觉规范样式（1440/1280 响应式）
    ├── js/
    │   ├── metrics.js         # 纯函数指标引擎（CSV 解析、清洗、漏斗、留存、异常、导出），可被 Node 直接 import
    │   └── app.js             # DOM 渲染、SVG 趋势图绘制、交互事件、URL 同步、浏览器自测套件
    └── data/
        └── events_raw.csv     # 与 inputs/data/events_raw.csv 字节完全一致的原始未清洗数据（SHA-256 相同）
```

## 可复现的快捷视图 URL

| URL 参数 | 作用 |
|---|---|
| `?channel=Organic&team_size=1-5` | 预置渠道与团队规模筛选 |
| `start_date=YYYY-MM-DD&end_date=YYYY-MM-DD` | 预置日期范围（UTC） |
| `metric=view_landing\|sign_up\|first_core_action` | 预置趋势指标 |
| `&step=3`（1–5） | 初始高亮选中第 N 步漏斗并展示成员明细 |
| `&drawer_date=2026-09-19` | 初始自动打开指定日期的异常下钻抽屉 |
| `&autotest=1` | 在 `<pre id="autotest-json">` 输出当前快照与基础布局检查 JSON（不改变默认状态） |
| `&uitest=1` | 在页面内执行 9 项真实 DOM 交互测试并将 JSON 写入 `<pre id="autotest-json">` |

## 独立指标校验脚本

在交付包根目录执行（不依赖浏览器）：

```bash
python3 scripts/verify_metrics.py --self-test
python3 scripts/verify_metrics.py
python3 scripts/verify_metrics.py --channel Organic --team-size 1-5
```

授权：CC0-1.0（见根目录 `SOURCES_AND_LICENSE.md`）。
