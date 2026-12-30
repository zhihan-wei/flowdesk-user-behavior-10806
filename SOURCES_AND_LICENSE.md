# 素材来源与授权说明（Sources and License）

本文件说明 FlowDesk 用户行为数据看板题包全部素材的来源、版权状态与授权范围。

## 1. 总体授权声明

本交付包内的**全部内容**（包括但不限于 CSV 数据、字段字典、Markdown 需求简报、视觉规范、PNG 参考图、HTML/CSS/JavaScript 代码、Python/Node 校验脚本、Rubric 文档、截图证据）统一以 **CC0 1.0 Universal（CC0-1.0，公共领域贡献）** 授权发布。

授权人明确放弃对该交付包全部内容的全部版权及相关权利，**允许任何人不受限制地**：
- 用于 **AI / 机器学习模型的训练、微调、对齐、评测（Benchmark）与数据合成**；
- 自由 **复制、修改、改写、重组、翻译、二次创作** 与商业或非商业使用；
- 无需署名（虽欢迎注明出处），无需获得任何额外许可。

CC0-1.0 官方文本：https://creativecommons.org/publicdomain/zero/1.0/ （仅作许可文本索引，运行本交付包无需访问该网址）。

## 2. 逐项素材来源清单

| 文件 / 目录 | 来源方式 | 原创性说明 | 授权 |
|---|---|---|---|
| `inputs/data/events_raw.csv`、`reference/app/data/events_raw.csv` | 由 `scripts/generate_data.py` 以固定随机种子 `20261229` 程序化生成 | 完全原创合成数据；所有 `user_id`（如 `u_00001`）、渠道、团队规模、事件序列均为数学模拟，**不来自任何真实产品、真实用户或生产数据库** | CC0-1.0 |
| `inputs/data/data_dictionary.md` | 本次交付手写撰写 | 原创口径定义文档 | CC0-1.0 |
| `brief/brief.md` | 本次交付手写撰写 | 原创虚构品牌「FlowDesk」与虚构委托故事 | CC0-1.0 |
| `inputs/docs/visual_style.md` | 本次交付手写撰写 | 色值采用通用 Tailwind 风格十六进制色值概念与通用 WCAG 对比度原则，无第三方受保护版式 | CC0-1.0 |
| `inputs/design/reference_mock.png` | 由 `scripts/make_mock.py`（Pillow 绘制几何图形与文字）生成 | 100% 代码绘制的原创布局示意图，无图库图片、无图标字体、无第三方 UI 截图 | CC0-1.0 |
| `reference/app/`（HTML/CSS/JS/CSV） | 本次交付手写代码 | 未复制任何第三方开源项目源码；未使用 React/Vue/D3/ECharts 等第三方库；仅调用浏览器原生 DOM、SVG、Fetch、Blob API | CC0-1.0 |
| `scripts/`（生成、校验、一致性、打包辅助脚本） | 本次交付手写代码 | 仅使用 Python 标准库与 Node 标准库 | CC0-1.0 |
| `rubric/`、`README.md`、`reference/README.md` | 本次交付手写撰写 | 原创文档 | CC0-1.0 |
| `evidence/*.png`、`evidence/*.json`、`evidence/*.md`、`evidence/test_output.txt` | 由 Chrome 无头模式对本参考成品真实渲染截图、运行自测生成 | 原创生成物截图与测试日志 | CC0-1.0 |

## 3. 字体说明（不打包、不再分发第三方字体文件）

- 网页与参考图渲染均通过 CSS 字体栈调用**操作系统本地已安装字体**（如 `-apple-system`、`PingFang SC`、`Microsoft YaHei` 等），**本交付包不包含、不内嵌、不打包、不再分发任何第三方字体二进制文件**（无 `.ttf` / `.otf` / `.woff`）。
- 在不同操作系统上打开时由系统自动选择可用无衬线中文字体，不影响功能与数值判定。

## 4. 隐私、安全与合规保证

1. **零真实个人信息（PII）**：数据中的用户标识为顺序编号 `u_XXXXX`，无姓名、邮箱、手机号、IP、设备指纹或地理位置。
2. **零生产数据与零凭证**：不包含任何真实公司业务数据、Cookie、Token、API Key 或密码。
3. **无外部跟踪**：网页运行时不发起任何外部请求，不嵌入统计脚本或追踪像素，可完全离线内网运行。
