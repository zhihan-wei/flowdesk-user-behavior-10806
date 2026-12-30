#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Original 1440x900 low-fidelity layout reference drawing (PIL, CC0-1.0)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "inputs" / "design" / "reference_mock.png"


def font(size, bold=False):
    candidates = [
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/Library/Fonts/Arial Unicode.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def main():
    W, H = 1440, 900
    img = Image.new("RGB", (W, H), "#F5F7FA")
    d = ImageDraw.Draw(img)

    f_title = font(22)
    f_card = font(15)
    f_small = font(12)
    f_kpi = font(28)
    f_tag = font(12)

    # Grid margin guides (32px margins, 12-col dashed light guides)
    margin = 32
    for i in range(13):
        x = margin + round(i * (W - 2 * margin) / 12)
        d.line([(x, 0), (x, H)], fill="#EDF1F7", width=1)
    d.line([(32, 0), (32, H)], fill="#CBD5E1", width=1)
    d.line([(W - 32, 0), (W - 32, H)], fill="#CBD5E1", width=1)

    # Header
    d.rounded_rectangle([32, 20, W - 32, 82], radius=12, fill="#FFFFFF", outline="#E2E8F0")
    d.text((52, 30), "FlowDesk · 团队空间用户行为看板（低保真布局参考 1440×900）", font=f_title, fill="#172033")
    d.text((52, 59), "布局参考：4 KPI（各 3 列） + 左漏斗（5 列）/ 右留存（7 列） + 全宽趋势（12 列） · 间距 24px · 配色与栅格见 visual_style.md", font=f_small, fill="#475569")

    # Filter bar
    d.rounded_rectangle([32, 96, W - 32, 150], radius=12, fill="#FFFFFF", outline="#E2E8F0")
    d.text((52, 115), "筛选条（跨 12 列）：渠道下拉 | 团队规模 | 起止日期 | 重置筛选 | 导出 CSV     （右侧实时显示：当前保留事件数 N）", font=f_card, fill="#334155")

    # 4 KPI cards (3 cols each, gap 24, container width 1376)
    inner_w = W - 64
    col_w = (inner_w - 11 * 24) / 12
    kpi_w = 3 * col_w + 2 * 24
    kpi_names = [("总激活用户数", "K1 · activated_users"), ("整体激活转化率", "K2 · activation_rate"), ("第 7 日留存率", "K3 · d7_retention"), ("人均核心动作数", "K4 · avg_core_actions")]
    for i, (t1, t2) in enumerate(kpi_names):
        x0 = 32 + i * (kpi_w + 24)
        d.rounded_rectangle([x0, 164, x0 + kpi_w, 276], radius=12, fill="#FFFFFF", outline="#CBD5E1", width=2)
        d.text((x0 + 20, 176), t1, font=f_card, fill="#334155")
        d.text((x0 + 20, 200), "30px 指标值", font=f_kpi, fill="#172033")
        d.text((x0 + 20, 246), t2 + "（含分母说明）", font=f_small, fill="#475569")

    # Middle row: funnel 5 cols, heatmap 7 cols
    funnel_w = 5 * col_w + 4 * 24
    heat_w = 7 * col_w + 6 * 24
    y_top, y_bot = 296, 572

    d.rounded_rectangle([32, y_top, 32 + funnel_w, y_bot], radius=12, fill="#FFFFFF", outline="#CBD5E1", width=2)
    d.text((52, y_top + 14), "5 步激活漏斗（跨 5 列）", font=f_card, fill="#172033")
    steps = ["1 访问落地页", "2 注册账号", "3 创建团队", "4 邀请成员", "5 7日内首次核心协作"]
    ratios = [1.0, 0.62, 0.52, 0.42, 0.33]
    for i, (s, r) in enumerate(zip(steps, ratios)):
        by = y_top + 50 + i * 34
        bw = int((funnel_w - 200) * r)
        color = "#BFDBFE" if i < 4 else "#93C5FD"
        d.rounded_rectangle([52, by, 52 + max(200, bw), by + 24], radius=5, fill=color, outline="#60A5FA")
        d.text((58, by + 4), s, font=f_small, fill="#0F172A")
        d.text((funnel_w - 96, by + 4), f"{int(r*100)}% / 流失", font=f_small, fill="#334155")
    d.text((52, y_bot - 28), "点击步骤 → 高亮该步 + 下方/侧方展示成员明细表", font=f_small, fill="#1D4ED8")

    hx = 32 + funnel_w + 24
    d.rounded_rectangle([hx, y_top, hx + heat_w, y_bot], radius=12, fill="#FFFFFF", outline="#CBD5E1", width=2)
    d.text((hx + 20, y_top + 14), "7 日留存热力矩阵（跨 7 列，5 个注册周 × D1–D7）", font=f_card, fill="#172033")
    heat_colors = ["#EFF6FF", "#BFDBFE", "#93C5FD", "#60A5FA", "#2563EB"]
    for r in range(5):
        ry = y_top + 56 + r * 36
        d.text((hx + 20, ry + 8), f"W{r+1} 周", font=f_small, fill="#334155")
        for c in range(7):
            cx = hx + 86 + c * ((heat_w - 110) / 7)
            cw = (heat_w - 110) / 7 - 6
            level = 1 + ((r + c) % 3)
            col = heat_colors[level]
            outline = "#1D4ED8" if c == 6 else None
            d.rectangle([cx, ry, cx + cw, ry + 28], fill=col, outline=outline, width=2 if c == 6 else 1)
            d.text((cx + 6, ry + 6), "xx%", font=f_small, fill="#0F172A" if level < 3 else "#FFFFFF")
    d.text((hx + 20, y_bot - 28), "D7 列加粗蓝框 · 悬停 title 显示留存人数/总人数分子分母", font=f_small, fill="#475569")

    # Trend full width
    ty_top, ty_bot = 592, 868
    d.rounded_rectangle([32, ty_top, W - 32, ty_bot], radius=12, fill="#FFFFFF", outline="#CBD5E1", width=2)
    d.text((52, ty_top + 12), "日趋势折线与异常标记（跨 12 列） — 指标切换：[落地页访问] [注册数] [首次核心协作]    红点=波峰  橙点=低谷", font=f_card, fill="#172033")
    # axis
    ax_l, ax_r, ax_t, ax_b = 80, W - 480, ty_top + 52, ty_bot - 40
    for gy in range(5):
        yy = ax_t + gy * (ax_b - ax_t) / 4
        d.line([(ax_l, yy), (ax_r, yy)], fill="#E2E8F0")
    pts = []
    for i in range(42):
        px = ax_l + i * (ax_r - ax_l) / 41
        py = ax_b - ((i * 17 + (i * i) % 13) % 55) / 80.0 * (ax_b - ax_t) - 18
        pts.append((px, py))
    d.line(pts, fill="#1D4ED8", width=3)
    for idx in [14, 20, 30]:
        px, py = pts[idx]
        d.ellipse([px - 7, py - 7, px + 7, py + 7], fill="#B91C1C" if idx != 30 else "#B45309", outline="#FFFFFF", width=2)

    # Dashed drawer placeholder on right of trend card
    dx0, dx1 = W - 460, W - 52
    d.rectangle([dx0, ty_top + 46, dx1, ty_bot - 24], fill="#F8FAFC", outline="#1D4ED8", width=2)
    d.text((dx0 + 14, ty_top + 58), "异常下钻抽屉示意（宽 380px）", font=f_small, fill="#1D4ED8")
    d.text((dx0 + 14, ty_top + 86), "• 日期 / 值 / 基线 / 偏离度", font=f_small, fill="#334155")
    d.text((dx0 + 14, ty_top + 110), "• 渠道构成 & 规模构成", font=f_small, fill="#334155")
    d.text((dx0 + 14, ty_top + 134), "• Campaign Top 线索", font=f_small, fill="#334155")
    d.text((dx0 + 14, ty_top + 166), "Esc / 遮罩 / 按钮可关闭", font=f_small, fill="#475569")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, format="PNG")
    print(f"Wrote {OUT} ({W}x{H})")


if __name__ == "__main__":
    main()
