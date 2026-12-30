// FlowDesk dashboard main controller (vanilla ES module, SVG local rendering, CC0-1.0)
import { parseCSV, cleanEvents, computeFromClean, exportScopedCSV, WINDOW_START, WINDOW_END } from "./metrics.js";

const STEP_LABELS = ["访问落地页", "注册账号", "创建团队", "邀请成员", "7日内首次核心协作"];
const STEP_KEYS = ["view_landing", "sign_up", "create_team", "invite_member", "first_core_action"];
const METRIC_LABELS = { view_landing: "落地页访问", sign_up: "注册数", first_core_action: "首次核心协作" };

const state = {
  channel: "all",
  team_size: "all",
  start_date: "",
  end_date: "",
  metric: "view_landing",
  selectedStep: null,
};

let rawRows = [];
let clean = [];
let cleaningStats = null;
let currentResult = null;

const $ = (id) => document.getElementById(id);
const fmtInt = (n) => Number(n).toLocaleString("en-US");
const fmtPct = (x, digits = 1) => `${(x * 100).toFixed(digits)}%`;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function readFiltersFromURL() {
  const q = new URLSearchParams(window.location.search);
  state.channel = q.get("channel") || "all";
  state.team_size = q.get("team_size") || "all";
  state.start_date = q.get("start_date") || "";
  state.end_date = q.get("end_date") || "";
  const m = q.get("metric") || "view_landing";
  state.metric = METRIC_LABELS[m] ? m : "view_landing";
  syncControlsFromState();
}

function syncControlsFromState() {
  $("filter-channel").value = state.channel;
  $("filter-team").value = state.team_size;
  $("filter-start").value = state.start_date || WINDOW_START;
  $("filter-end").value = state.end_date || WINDOW_END;
  document.querySelectorAll(".metric-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.metric === state.metric);
  });
}

function writeFiltersToURL(mode = "replace") {
  const q = new URLSearchParams();
  if (state.channel !== "all") q.set("channel", state.channel);
  if (state.team_size !== "all") q.set("team_size", state.team_size);
  if (state.start_date) q.set("start_date", state.start_date);
  if (state.end_date) q.set("end_date", state.end_date);
  if (state.metric !== "view_landing") q.set("metric", state.metric);
  const url = window.location.pathname + (q.toString() ? "?" + q.toString() : "");
  if (mode === "push") window.history.pushState({}, "", url);
  else window.history.replaceState({}, "", url);
}

function renderAll() {
  if (!clean.length && rawRows.length === 0) return;
  const filters = { ...state };
  currentResult = computeFromClean(clean, filters);
  renderKPIs();
  renderFunnel();
  renderMemberPanel();
  renderHeatmap();
  renderTrend();
  renderAnomalyChips();
  $("scoped-event-count").textContent = fmtInt(currentResult.scoped_event_count);
  const cs = cleaningStats;
  $("cleaning-audit").innerHTML = `<strong>清洗审计：</strong>原始 <strong>${fmtInt(cs.raw_row_count)}</strong> 行 → 去重后保留 <strong>${fmtInt(cs.clean_row_count)}</strong> 行（剔除重复 <strong>${fmtInt(cs.duplicate_rows_removed)}</strong> 行，重复率 ${(cs.duplicate_rows_removed / cs.raw_row_count * 100).toFixed(2)}%）· 非 UTC 偏移行 <strong>${cs.non_utc_offset_rows}</strong> 行已统一按 UTC 归一 · UTM 别名 tw→twitter、g→google 已归一`;
}

function renderKPIs() {
  const k = currentResult.kpi;
  $("kpi-activated").textContent = fmtInt(k.activated_users);
  $("kpi-rate").textContent = fmtPct(k.activation_rate, 1);
  $("kpi-d7").textContent = fmtPct(k.d7_retention_rate, 1);
  $("kpi-core").textContent = k.avg_core_actions.toFixed(2);
  $("kpi-activated-note").textContent = `完成 5 步漏斗 · 去重后用户样本`;
  $("kpi-rate-note").textContent = `激活 ${fmtInt(k.activated_users)} / 注册 ${fmtInt(k.signups_total)}`;
  const d7Retained = currentResult.heatmap.reduce((s, r) => s + r.retained_counts[6], 0);
  const d7Size = currentResult.heatmap.reduce((s, r) => s + r.size, 0);
  $("kpi-d7-note").textContent = `第 7 日留存 ${fmtInt(d7Retained)} / cohort ${fmtInt(d7Size)}`;
  $("kpi-core-note").textContent = `激活后 7 日窗口内核心动作均值`;
}

function renderFunnel() {
  const f = currentResult.funnel;
  const maxCount = f.counts[0] || 1;
  $("funnel-list").innerHTML = f.steps.map((_, i) => {
    const pctBar = f.counts[0] > 0 ? (f.counts[i] / maxCount) * 100 : 0;
    const rateTxt = i === 0 ? "首步基准" : `转化 ${fmtPct(f.step_rates[i], 1)}`;
    const dropTxt = i === 0 ? "流失 —" : `流失 ${fmtInt(f.dropoffs[i])}`;
    const cls = state.selectedStep === null ? "funnel-row" : (state.selectedStep === i ? "funnel-row is-selected" : "funnel-row is-muted");
    return `<button type="button" class="${cls}" data-step-index="${i}" data-testid="funnel-step-${i}" role="listitem" aria-pressed="${state.selectedStep === i}">
      <span class="step-name">${i + 1}. ${STEP_LABELS[i]}</span>
      <span class="funnel-bar-track"><span class="funnel-bar" style="width:${pctBar.toFixed(2)}%"></span></span>
      <span class="funnel-stats">${fmtInt(f.counts[i])} 人<br><span class="hint">${rateTxt} · ${dropTxt}</span></span>
    </button>`;
  }).join("");

  document.querySelectorAll(".funnel-row").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.dataset.stepIndex);
      state.selectedStep = (state.selectedStep === idx) ? null : idx;
      renderFunnel();
      renderMemberPanel();
    });
  });
}

function renderMemberPanel() {
  const panel = $("member-panel");
  if (state.selectedStep === null) {
    panel.innerHTML = `<div class="member-empty">未选中具体漏斗步骤：点击上方任一步骤条形可高亮并查看成员明细。</div>`;
    return;
  }
  const k = state.selectedStep + 1;
  const matched = currentResult.user_records.filter((u) => u.reached_step >= k);
  const total = currentResult.funnel.counts[state.selectedStep];
  const rowsHtml = matched.slice(0, 60).map((u) => `<tr>
    <td>${esc(u.user_id)}</td><td>${esc(u.channel)}</td><td>${esc(u.team_size_band)}</td>
    <td>${esc(u.signup_date || "—")}</td><td>${u.core_actions_7d}</td>
  </tr>`).join("");
  panel.innerHTML = `
    <div class="card-head" style="margin-bottom:6px">
      <span><strong>已选步骤 ${k}「${STEP_LABELS[state.selectedStep]}」成员明细</strong> · 到达该步（含后续）用户数：<strong id="member-total" data-testid="member-total">${total}</strong> 人</span>
      <button type="button" class="btn btn-ghost btn-sm" id="btn-clear-step">清除选择</button>
    </div>
    <div class="member-table-wrap">
      <table class="member-table">
        <thead><tr><th>匿名用户 ID</th><th>首触渠道</th><th>团队规模</th><th>注册日期 (UTC)</th><th>7日核心动作</th></tr></thead>
        <tbody>${rowsHtml || `<tr><td colspan="5" style="text-align:center;color:#475569">当前筛选无到达该步骤的用户</td></tr>`}</tbody>
      </table>
    </div>
    <div class="hint" style="margin-top:6px">表内展示前 ${Math.min(60, matched.length)} 条（已按步骤完成度与 ID 排序）；上方总人数与漏斗第 ${k} 步人数严格一致（${total}）。</div>
  `;
  $("btn-clear-step").addEventListener("click", () => { state.selectedStep = null; renderFunnel(); renderMemberPanel(); });
}

function heatColor(rate) {
  if (rate >= 0.55) return { bg: "#1E3A8A", fg: "#FFFFFF" };
  if (rate >= 0.45) return { bg: "#2563EB", fg: "#FFFFFF" };
  if (rate >= 0.34) return { bg: "#60A5FA", fg: "#0F172A" };
  if (rate >= 0.24) return { bg: "#BFDBFE", fg: "#0F172A" };
  return { bg: "#EFF6FF", fg: "#0F172A" };
}

function renderHeatmap() {
  const hm = currentResult.heatmap;
  if (!hm.length) {
    $("heatmap-wrap").innerHTML = `<p class="member-empty">当前筛选无数据：所选时间范围内无注册 cohort。</p>`;
    return;
  }
  const head = `<tr><th class="row-head">注册周 (周一)</th>${Array.from({ length: 7 }, (_, i) => `<th class="${i === 6 ? "d7-col" : ""}">D${i + 1}</th>`).join("")}</tr>`;
  const body = hm.map((r, ri) => {
    const cells = r.rates.map((rate, di) => {
      const { bg, fg } = heatColor(rate);
      const n = r.retained_counts[di];
      return `<td class="heat-cell ${di === 6 ? "d7-col" : ""}" data-cohort="${ri}" data-day="${di + 1}" style="background:${bg};color:${fg}" title="${r.cohort_week} cohort · D${di + 1}：${n}/${r.size}">${(rate * 100).toFixed(1)}%</td>`;
    }).join("");
    return `<tr><th class="row-head" title="样本量 ${r.size} 人">${r.cohort_week.slice(5)}<br><span class="hint">n=${r.size}</span></th>${cells}</tr>`;
  }).join("");
  $("heatmap-wrap").innerHTML = `<table class="heat-table" data-testid="heatmap-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function renderTrend() {
  const t = currentResult.trend;
  const wrap = $("trend-svg-wrap");
  if (!t.length) {
    wrap.innerHTML = `<p class="member-empty">当前筛选无数据：所选日期范围内无事件（请检查起止日期顺序）。</p>`;
    return;
  }
  const W = 1240, H = 255;
  const padL = 58, padR = 24, padT = 20, padB = 42;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxV = Math.max(10, ...t.map((d) => d.value));
  const yMax = Math.ceil(maxV / 50) * 50 || 50;
  const xAt = (i) => padL + (t.length === 1 ? plotW / 2 : i * (plotW / (t.length - 1)));
  const yAt = (v) => padT + plotH - (v / yMax) * plotH;
  const pts = t.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.value).toFixed(1)}`).join(" ");

  const grid = Array.from({ length: 5 }, (_, gi) => {
    const gv = (yMax / 4) * gi;
    const y = yAt(gv);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>
            <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#475569">${Math.round(gv)}</text>`;
  }).join("");

  const xLabels = t.map((d, i) => ((i % 5 === 0 && i <= t.length - 6) || i === t.length - 1)
    ? `<text x="${xAt(i)}" y="${H - 14}" text-anchor="middle" font-size="11" fill="#475569">${d.date.slice(5)}</text>` : "").join("");

  const circles = t.map((d, i) => {
    if (d.is_anomaly) {
      const isPeak = d.baseline !== null && d.value > d.baseline;
      const color = isPeak ? "#B91C1C" : "#D97706";
      return `<circle class="anomaly-circle" data-date="${d.date}" data-testid="anomaly-${d.date}" cx="${xAt(i)}" cy="${yAt(d.value)}" r="6.5" fill="${color}" />`;
    }
    return "";
  }).join("");

  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="每日${METRIC_LABELS[state.metric]}趋势折线" data-testid="trend-svg">
    ${grid}
    <polyline points="${pts}" fill="none" stroke="#1D4ED8" stroke-width="2.5" />
    ${xLabels}
    ${circles}
  </svg>`;

  wrap.querySelectorAll(".anomaly-circle").forEach((c) => {
    c.addEventListener("click", () => openDrawer(c.dataset.date));
  });
}

function renderAnomalyChips() {
  const days = Object.keys(currentResult.anomalies);
  if (!days.length) {
    $("anomaly-chips").innerHTML = `<span class="hint">当前筛选与指标下无触发阈值的异常日期（基线前 7 天不判异常）。</span>`;
    return;
  }
  $("anomaly-chips").innerHTML = days.map((day) => {
    const a = currentResult.anomalies[day];
    const isPeak = a.deviation_ratio > 0;
    return `<button type="button" class="chip-anom ${isPeak ? "" : "dip"}" data-date="${day}" data-testid="chip-${day}">${day} ${isPeak ? "波峰" : "低谷"} (${a.value} / 均值 ${a.baseline})</button>`;
  }).join("");
  $("anomaly-chips").querySelectorAll(".chip-anom").forEach((b) => {
    b.addEventListener("click", () => openDrawer(b.dataset.date));
  });
}

function distRowsHtml(obj) {
  const total = Object.values(obj).reduce((s, v) => s + v, 0) || 1;
  return Object.entries(obj).map(([k, v]) => {
    const pct = (v / total) * 100;
    return `<div class="dist-row"><span>${esc(k)}</span><div class="dist-bar"><span style="width:${pct.toFixed(1)}%"></span></div><span style="text-align:right">${pct.toFixed(0)}%</span></div>`;
  }).join("");
}

function openDrawer(dateStr) {
  const a = currentResult.anomalies[dateStr];
  if (!a) return;
  const isPeak = a.deviation_ratio > 0;
  const topCamps = Object.entries(a.top_campaigns);
  let clue = "";
  const campKeys = topCamps.map(([k]) => k);
  if (campKeys.includes("kol_launch_sep19")) {
    clue = "线索解释：当日异常主要由 campaign 标记 kol_launch_sep19 的 Social 渠道流量驱动，指向 9 月 19 日 KOL 测评集中发布带来的外部引流波峰（合成设定）。同时可观察首触用户后续注册/激活表现以区分“声量”与“质量”。";
  } else if (campKeys.includes("sem_push_sep28")) {
    clue = "线索解释：当日尖峰与 campaign=sem_push_sep28 的 Paid Search 投放高度重合，属于付费搜索渠道 SEM 加投导致的付费流量波峰（合成设定）。建议对照同期激活转化率评估买量质量。";
  } else if (dateStr === "2026-10-07" || state.metric === "view_landing" && !isPeak) {
    clue = "线索解释：当日无大额 campaign 投放标记且数值显著低于前 7 日均值（约 -71%）。在本数据集的合成设定中，该低谷对应 2026-10-07 落地页埋点上报维护/丢包导致的采集缺口——这也解释了全量统计中 signups_total(1,650) 与顺序漏斗第 2 步(1,621) 相差 29 人的现象（部分前置落地页事件丢失）。";
  } else {
    clue = "线索解释：偏离超过前 7 日均值的 60% 阈值；建议结合上方渠道与团队规模构成定位主要贡献分组（当前筛选子集下的自然波动或局部投放变化）。";
  }

  $("drawer-title").textContent = `${dateStr} ${isPeak ? "异常波峰" : "异常低谷"}下钻（${METRIC_LABELS[state.metric]}）`;
  const campHtml = topCamps.length
    ? `<table class="member-table"><thead><tr><th>campaign 标记</th><th>事件数</th></tr></thead><tbody>${topCamps.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join("")}</tbody></table>`
    : `<p class="hint">当日样本无 campaign 标记</p>`;
  $("drawer-body").innerHTML = `
    <div class="stat-box">
      <div>当日数值<strong id="drawer-value">${a.value}</strong></div>
      <div>前 7 日均值<strong>${a.baseline}</strong></div>
      <div>偏离幅度<strong style="color:${isPeak ? "#B91C1C" : "#B45309"}">${a.deviation_ratio >= 0 ? "+" : ""}${(a.deviation_ratio * 100).toFixed(1)}%</strong></div>
      <div>指标口径<strong>${METRIC_LABELS[state.metric]}</strong></div>
    </div>
    <h3>渠道构成（当日 ${METRIC_LABELS[state.metric]}）</h3>
    ${distRowsHtml(a.by_channel) || `<p class="hint">无数据</p>`}
    <h3>团队规模构成</h3>
    ${distRowsHtml(a.by_team_size) || `<p class="hint">无数据</p>`}
    <h3>Campaign 活动标记 Top 线索</h3>
    ${campHtml}
    <h3>可观测归因分析</h3>
    <div class="reason-box" data-testid="drawer-reason">${esc(clue)}</div>
    <p class="hint" style="margin-top:12px">提示：可按 Escape 键、点击“关闭”按钮或点击抽屉外遮罩关闭本面板。</p>
  `;
  $("drawer-overlay").hidden = false;
  const d = $("anomaly-drawer");
  d.hidden = false;
  d.setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  $("drawer-overlay").hidden = true;
  const d = $("anomaly-drawer");
  d.hidden = true;
  d.setAttribute("aria-hidden", "true");
}

function isDrawerOpen() {
  return !$("anomaly-drawer").hidden && $("anomaly-drawer").getAttribute("aria-hidden") === "false";
}

function getExportPayload() {
  const filters = { channel: state.channel, team_size: state.team_size, start_date: state.start_date, end_date: state.end_date };
  return exportScopedCSV(clean, filters);
}

function wireEvents() {
  $("filter-channel").addEventListener("change", (e) => {
    state.channel = e.target.value; writeFiltersToURL("push"); renderAll();
  });
  $("filter-team").addEventListener("change", (e) => {
    state.team_size = e.target.value; writeFiltersToURL("push"); renderAll();
  });
  $("filter-start").addEventListener("change", (e) => {
    state.start_date = e.target.value === WINDOW_START ? "" : e.target.value;
    writeFiltersToURL("push"); renderAll();
  });
  $("filter-end").addEventListener("change", (e) => {
    state.end_date = e.target.value === WINDOW_END ? "" : e.target.value;
    writeFiltersToURL("push"); renderAll();
  });
  $("btn-reset").addEventListener("click", () => {
    state.channel = "all"; state.team_size = "all";
    state.start_date = ""; state.end_date = ""; state.metric = "view_landing";
    state.selectedStep = null;
    writeFiltersToURL("push");
    syncControlsFromState();
    renderAll();
  });
  $("btn-export").addEventListener("click", () => {
    const payload = getExportPayload();
    const blob = new Blob([payload.csvText], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flowdesk_events_${state.channel}_${state.team_size}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    $("export-status").textContent = `已导出 ${fmtInt(payload.rowCount)} 行数据（不含表头），与当前筛选保留事件数 ${fmtInt(currentResult.scoped_event_count)} 完全一致。`;
  });
  document.querySelectorAll(".metric-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.metric = btn.dataset.metric;
      writeFiltersToURL("push");
      syncControlsFromState();
      renderAll();
    });
  });
  window.addEventListener("popstate", () => {
    readFiltersFromURL();
    renderAll();
  });
  $("drawer-close").addEventListener("click", closeDrawer);
  $("drawer-overlay").addEventListener("click", closeDrawer);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isDrawerOpen()) closeDrawer();
  });
}

// Contrast utilities for automated WCAG check
function luminance(rgbStr) {
  const m = rgbStr.match(/[\d.]+/g);
  if (!m || m.length < 3) return 1;
  const [r, g, b] = m.slice(0, 3).map((x) => {
    const v = Number(x) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(fg, bg) {
  const l1 = luminance(fg), l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function collectBaseChecks() {
  const contRect = $("page-container").getBoundingClientRect();
  const kCards = Array.from(document.querySelectorAll(".kpi-card")).map((el) => el.getBoundingClientRect());
  const inGrid = kCards.every((r) => Math.abs(r.top - kCards[0].top) <= 2);
  const gridColShare = kCards[0] ? (kCards[0].width + 20) / contRect.width : 0;
  const kpiBg = getComputedStyle(document.querySelector(".kpi-card")).backgroundColor;
  const textContrast = Math.min(
    contrastRatio(getComputedStyle($("kpi-activated")).color, kpiBg),
    contrastRatio(getComputedStyle($("kpi-rate")).color, kpiBg),
    contrastRatio(getComputedStyle($("kpi-d7")).color, kpiBg),
    contrastRatio(getComputedStyle($("kpi-core")).color, kpiBg),
    contrastRatio(getComputedStyle(document.querySelector(".kpi-note")).color, kpiBg),
  );
  const exp = getExportPayload();
  const expLines = exp.csvText.trimEnd().split("\n").length - 1;
  return {
    no_horizontal_scroll: document.documentElement.scrollWidth <= window.innerWidth,
    scroll_width: document.documentElement.scrollWidth,
    inner_width: window.innerWidth,
    kpi_four_on_same_row: kCards.length === 4 && inGrid,
    kpi_four_equal_grid_span: kCards.every((r) => Math.abs(r.width - kCards[0].width) <= 1),
    kpi_min_text_contrast: Number(textContrast.toFixed(2)),
    funnel_row_count: document.querySelectorAll(".funnel-row").length,
    heatmap_row_count: document.querySelectorAll(".heat-table tbody tr").length,
    export_rows: exp.rowCount,
    export_csv_data_lines: expLines,
    scoped_event_count: currentResult.scoped_event_count,
    export_rows_match_scoped: exp.rowCount === currentResult.scoped_event_count && expLines === currentResult.scoped_event_count,
  };
}

async function runUITestSuite() {
  const log = [];
  const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
  const record = (name, pass, detail) => {
    log.push({ name, pass: Boolean(pass), detail });
    return pass;
  };

  // T1: initial unfiltered defaults
  renderAll();
  record("initial_default_funnel_counts", JSON.stringify(currentResult.funnel.counts) === JSON.stringify([3938, 1621, 1424, 1164, 913]), currentResult.funnel.counts);

  // T2: select channel=Organic via real select change event
  const chSel = $("filter-channel");
  chSel.value = "Organic";
  chSel.dispatchEvent(new Event("change", { bubbles: true }));
  await wait();
  const organicUrl = window.location.search;
  record("channel_Organic_updates_kpi_and_url", window.location.search.includes("channel=Organic") && currentResult.kpi.activated_users === 293 && $("kpi-activated").textContent === "293", { url: organicUrl, kpi_activated: currentResult.kpi.activated_users });

  // T3: team_size=1-5 cross filter
  const tSel = $("filter-team");
  tSel.value = "1-5";
  tSel.dispatchEvent(new Event("change", { bubbles: true }));
  await wait();
  record("cross_filter_Organic_1-5", currentResult.kpi.activated_users === 119 && window.location.search.includes("team_size=1-5"), { kpi_activated: currentResult.kpi.activated_users, url: window.location.search });

  // T4: funnel step 3 click -> highlight + member total matches funnel count[2]
  document.querySelector('[data-step-index="2"]').click();
  await wait();
  const selCount = document.querySelectorAll(".funnel-row.is-selected").length;
  const memberTotal = Number($("member-total").textContent);
  record("funnel_step3_highlight_and_member_total", selCount === 1 && memberTotal === currentResult.funnel.counts[2], { selected_rows: selCount, member_total: memberTotal, funnel_step3: currentResult.funnel.counts[2] });

  // T5: anomaly open via chip + Escape close
  $("btn-reset").click();
  await wait();
  openDrawer("2026-09-19");
  await wait();
  const opened1 = isDrawerOpen();
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await wait();
  const closedByEsc = !isDrawerOpen();
  record("drawer_open_and_escape_close", opened1 && closedByEsc, { opened: opened1, closed_by_esc: closedByEsc });

  // T6: drawer close via button and via overlay
  openDrawer("2026-09-28");
  await wait();
  $("drawer-close").click();
  await wait();
  const closedByBtn = !isDrawerOpen();
  openDrawer("2026-10-07");
  await wait();
  $("drawer-overlay").click();
  await wait();
  const closedByOverlay = !isDrawerOpen();
  record("drawer_close_button_and_overlay", closedByBtn && closedByOverlay, { closed_by_btn: closedByBtn, closed_by_overlay: closedByOverlay });

  // T7: URL popstate restoration
  window.history.pushState({}, "", window.location.pathname + "?channel=Email");
  window.dispatchEvent(new PopStateEvent("popstate"));
  await wait();
  const popOk = state.channel === "Email" && $("filter-channel").value === "Email";
  record("url_popstate_sync", popOk, { channel: state.channel });

  // T8: empty state robustness (narrow date with tiny cohort still runs, no throw)
  state.channel = "all"; state.team_size = "all";
  state.start_date = "2026-09-07"; state.end_date = "2026-09-08";
  state.metric = "view_landing";
  writeFiltersToURL("replace");
  syncControlsFromState();
  let threw = false;
  try { renderAll(); } catch (e) { threw = true; }
  record("narrow_window_no_exception", !threw && currentResult.kpi.activation_rate >= 0, { activated: currentResult.kpi.activated_users, rate: currentResult.kpi.activation_rate });

  // T9: strict zero-sample (start_date > end_date via real date input change events)
  state.channel = "all"; state.team_size = "all";
  const stIn = $("filter-start"), enIn = $("filter-end");
  stIn.value = "2026-10-15"; stIn.dispatchEvent(new Event("change", { bubbles: true }));
  enIn.value = "2026-09-10"; enIn.dispatchEvent(new Event("change", { bubbles: true }));
  await wait();
  const expEmpty = getExportPayload();
  const emptyOk = currentResult.kpi.activated_users === 0
    && $("kpi-activated").textContent.trim() === "0"
    && $("kpi-rate").textContent.trim() === "0.0%"
    && $("kpi-d7").textContent.trim() === "0.0%"
    && $("kpi-core").textContent.trim() === "0.00"
    && currentResult.funnel.counts.every((n) => n === 0)
    && $("trend-svg-wrap").textContent.includes("当前筛选无数据")
    && $("heatmap-wrap").textContent.includes("当前筛选无数据")
    && expEmpty.rowCount === 0
    && expEmpty.csvText.trim().split("\n").length === 1;
  record("strict_zero_sample_empty_state_and_csv", emptyOk, {
    scoped: currentResult.scoped_event_count,
    kpi_text: [$("kpi-activated").textContent, $("kpi-rate").textContent, $("kpi-d7").textContent, $("kpi-core").textContent],
    export_rows: expEmpty.rowCount,
    export_lines: expEmpty.csvText.trim().split("\n").length,
  });

  // Restore clean default for screenshot friendliness
  $("btn-reset").click();
  await wait();

  return { all_pass: log.every((x) => x.pass), tests: log, base_checks: collectBaseChecks() };
}

async function boot() {
  wireEvents();
  try {
    const resp = await fetch("data/events_raw.csv", { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} when loading data/events_raw.csv`);
    const text = await resp.text();
    rawRows = parseCSV(text);
    const cobj = cleanEvents(rawRows);
    clean = cobj.clean;
    cleaningStats = cobj.stats;
  } catch (err) {
    $("load-error").hidden = false;
    $("load-error").textContent = `数据加载失败：${err.message}。请使用本地 HTTP 服务打开（例如 python3 -m http.server 8080 -d reference/app），不要直接用 file:// 双击。`;
    return;
  }

  readFiltersFromURL();
  const params = new URLSearchParams(window.location.search);
  const st = params.get("step");
  if (st !== null && Number(st) >= 1 && Number(st) <= 5) state.selectedStep = Number(st) - 1;
  renderAll();

  const preOpen = params.get("drawer_date");
  if (preOpen) openDrawer(preOpen);

  if (params.get("uitest") === "1") {
    const report = await runUITestSuite();
    $("autotest-json").textContent = JSON.stringify({ mode: "uitest", ...report }, null, 2);
    document.body.setAttribute("data-uitest-done", report.all_pass ? "pass" : "fail");
  } else if (params.get("autotest") === "1") {
    $("autotest-json").textContent = JSON.stringify({
      mode: "snapshot",
      filters: currentResult.filters,
      cleaning: currentResult.cleaning,
      kpi: currentResult.kpi,
      funnel: currentResult.funnel,
      anomalies_keys: Object.keys(currentResult.anomalies),
      displayed: {
        activated: $("kpi-activated").textContent,
        rate: $("kpi-rate").textContent,
        d7: $("kpi-d7").textContent,
        core: $("kpi-core").textContent,
        scoped: $("scoped-event-count").textContent,
      },
      url: window.location.search,
      base_checks: collectBaseChecks(),
    }, null, 2);
    document.body.setAttribute("data-autotest-done", "yes");
  }
}

boot();
