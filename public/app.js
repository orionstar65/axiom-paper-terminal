import {
  STORAGE_KEY, DEFAULT_SETTINGS, createState, hydrateState, getMarket,
  quote, edgePP, stats, validateSettings, validateBuy,
  executeBuy, executeClose, updatePrices, runBotScan, logEvent
} from "/src/engine.mjs";

const $ = selector => document.querySelector(selector);
const money = value => "$" + Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = value => value >= 1000000 ? "$" + (value / 1000000).toFixed(1) + "M" : "$" + (value / 1000).toFixed(0) + "K";
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const signed = value => (value >= 0 ? "+" : "") + money(value);
const pct = value => (value * 100).toFixed(1) + "%";
const dateText = value => new Date(value).toLocaleString();

let state;
let storageOK = true;
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  state = saved ? hydrateState(JSON.parse(saved)) : createState();
} catch {
  state = createState();
  storageOK = false;
}

let view = "overview";
let filter = "All";
let search = "";
let activeMarket = null;
let selectedSide = "YES";
let toastTimer = null;
let tickCount = 0;

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); storageOK = true; }
  catch { storageOK = false; }
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("visible"), 3300);
}

function setState(next) {
  state = next;
  persist();
  render();
}

function renderChart() {
  const points = state.history.slice(-70).map(x => x.equity);
  const values = points.length ? points : [state.startCash];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const middle = (min + max) / 2;
  const span = Math.max(45, (max - min) * 1.6);
  const low = middle - span / 2;
  const high = middle + span / 2;
  const coords = values.map((v, i) => [
    8 + i * 664 / Math.max(1, values.length - 1),
    205 - (v - low) / (high - low) * 185
  ]);
  const path = coords.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const last = coords[coords.length - 1];
  return '<svg class="chart" viewBox="0 0 680 220" role="img" aria-label="Simulated equity history">' +
    '<defs><linearGradient id="equity-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#83efc0" stop-opacity=".27"/><stop offset="100%" stop-color="#83efc0" stop-opacity="0"/></linearGradient></defs>' +
    '<path class="chart-grid" d="M0 40H680 M0 95H680 M0 150H680 M0 205H680"/>' +
    '<path d="' + path + ' L ' + last[0].toFixed(1) + ' 210 L 8 210 Z" fill="url(#equity-fill)"/>' +
    '<path d="' + path + '" fill="none" stroke="#83efc0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="5" fill="#83efc0"/>' +
    '</svg><div class="chart-axis"><span>Session start</span><span>Simulation history</span><span>Now</span></div>';
}

function marketRow(m) {
  const yesEdge = edgePP(state, m, "YES");
  const noEdge = edgePP(state, m, "NO");
  const hasForecast = yesEdge !== null;
  const side = hasForecast && noEdge > yesEdge ? "NO" : "YES";
  const bestEdge = hasForecast ? Math.max(yesEdge, noEdge) : null;
  const watched = state.watchlist.includes(m.id);
  return '<tr><td><div class="market-name">' + escapeHTML(m.title) + '</div><div class="market-id">' + escapeHTML(m.id) + ' · Synthetic listing</div></td>' +
    '<td><span class="pill">' + escapeHTML(m.category) + '</span></td>' +
    '<td><div class="prob"><div class="bar"><i style="width:' + (m.yes * 100).toFixed(1) + '%"></i></div>' + pct(m.yes) + '</div></td>' +
    '<td>' + (hasForecast ? '<span class="' + (bestEdge >= state.settings.minEdgePP ? "positive" : "negative") + '">' + side + ' · ' + bestEdge.toFixed(1) + ' pp</span>' : '<span class="subtext">Not scored</span>') + '</td>' +
    '<td>' + compact(m.volume24h) + '</td>' +
    '<td><button class="button small ghost" data-action="watch" data-id="' + m.id + '" aria-label="Toggle watchlist">' + (watched ? "★" : "☆") + '</button> <button class="button small" data-action="market" data-id="' + m.id + '">Details / Trade</button></td></tr>';
}

function marketTable(markets) {
  return '<div class="table-scroll"><table><thead><tr><th>Market</th><th>Category</th><th>YES price</th><th>Forecast edge</th><th>Demo volume</th><th></th></tr></thead><tbody>' +
    (markets.length ? markets.map(marketRow).join("") : '<tr><td colspan="6"><div class="empty">No matching markets.</div></td></tr>') +
    '</tbody></table></div>';
}

function recentActivity(limit = 5) {
  return state.events.slice(0, limit).map(e => '<div class="activity"><div class="activity-icon ' + escapeHTML(e.type) + '">' +
    (e.type === "trade" ? "↗" : e.type === "stop" ? "!" : "⌁") + '</div><div><div class="activity-text">' +
    escapeHTML(e.message) + '</div><div class="activity-time">' + dateText(e.at) + '</div></div></div>').join("");
}

function renderOverview() {
  const s = stats(state);
  const markets = [...state.markets].sort((a, b) => {
    const ea = edgePP(state, a, "YES");
    const eb = edgePP(state, b, "YES");
    return (eb ?? -1000) - (ea ?? -1000);
  }).slice(0, 4);
  return '<div class="grid4">' +
    statCard("Portfolio equity", money(s.equity), "Virtual account value") +
    statCard("Total P&L", signed(s.pnl), "Realized + unrealized", s.pnl >= 0 ? "positive" : "negative") +
    statCard("Available cash", money(state.cash), "Unallocated virtual funds") +
    statCard("Open exposure", money(s.exposure), state.positions.length + " open positions") +
    '</div><div class="grid2"><section class="panel"><div class="panel-head"><div><h2>Portfolio performance</h2><div class="sub">Bid-side liquidation marks · Simulated</div></div><span class="pill">PAPER</span></div><div class="panel-body"><div class="chart-value">' + money(s.equity) + '</div>' + renderChart() + '</div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Autonomous engine</h2><div class="sub">User-forecast probability edge</div></div><span class="pill ' + (state.botStatus === "running" ? "good" : "") + '">' + state.botStatus.toUpperCase() + '</span></div>' +
    '<div class="panel-body"><div class="engine-status"><strong>' + (state.emergency ? "Emergency lock engaged" : state.botStatus === "running" ? "Scanning forecast markets" : "Awaiting activation") + '</strong><small>Foreground only · No 24/7 background execution</small></div>' +
    engineRow("Minimum net edge", state.settings.minEdgePP.toFixed(1) + " pp") +
    engineRow("Scan interval", "10 seconds") +
    engineRow("Completed scans", String(state.scans)) +
    engineRow("Orders in last hour", s.buysLastHour + " / " + state.settings.maxOrdersPerHour) +
    engineRow("Markets with forecasts", String(Object.keys(state.forecasts).length)) +
    '<div class="actions"><button class="button primary" data-action="toggle-bot" ' + (state.emergency ? "disabled" : "") + '>' + (state.botStatus === "running" ? "Ⅱ Pause engine" : "▶ Start engine") + '</button><button class="button" data-view="risk">Risk settings</button></div></div></section></div>' +
    '<section class="panel"><div class="panel-head"><div><h2>Opportunity radar</h2><div class="sub">Synthetic markets · Only user forecasts produce scores</div></div><button class="button small ghost" data-view="markets">Full scanner →</button></div>' + marketTable(markets) + '</section>' +
    '<section class="panel" style="margin-top:16px"><div class="panel-head"><div><h2>Recent activity</h2><div class="sub">Orders and safety events</div></div><button class="button small ghost" data-view="activity">All events →</button></div>' + recentActivity(4) + '</section>';
}

function statCard(label, value, sub, extra = "") {
  return '<div class="panel stat"><div class="label">' + label + '</div><div class="value ' + extra + '">' + value + '</div><div class="sub">' + sub + '</div></div>';
}

function engineRow(label, value) {
  return '<div class="engine-row"><span>' + label + '</span><strong>' + value + '</strong></div>';
}

function renderMarkets() {
  const filtered = state.markets.filter(m =>
    (filter === "All" || m.category === filter || filter === "Watchlist" && state.watchlist.includes(m.id)) &&
    (m.title.toLowerCase().includes(search) || m.id.toLowerCase().includes(search))
  );
  return '<p class="subtext">Explore fictional prediction markets, enter your own probability forecasts, and place simulated YES/NO orders. Prices move randomly every five seconds.</p>' +
    '<section class="panel"><div class="filters">' +
    ["All", "Watchlist", "Crypto", "Macro", "Technology", "World"].map(c =>
      '<button class="filter ' + (filter === c ? "active" : "") + '" data-filter="' + c + '">' + c + '</button>').join("") +
    '<input id="market-search" class="search" placeholder="Search synthetic markets..." value="' + escapeHTML(search) + '" aria-label="Search markets"></div>' +
    marketTable(filtered) + '</section><div class="notice">These are demonstration markets, not Polymarket listings. Synthetic volume and quote values do not represent executable liquidity.</div>';
}

function renderPositions() {
  const s = stats(state);
  const rows = state.positions.map(p => {
    const m = getMarket(state, p.marketId);
    const q = quote(m, p.side, state.settings);
    const mark = p.shares * q.sellPrice * (1 - q.feeRate);
    const profit = mark - p.cost;
    return '<tr><td><div class="market-name">' + escapeHTML(m.title) + '</div><div class="market-id">' + m.id + '</div></td>' +
      '<td><span class="pill">' + p.side + '</span></td><td>' + p.shares.toFixed(3) + '</td><td>' + money(p.cost / p.shares) + '</td>' +
      '<td>' + money(q.sellPrice) + '</td><td class="' + (profit >= 0 ? "positive" : "negative") + '">' + signed(profit) + '</td>' +
      '<td><button class="button small" data-action="close" data-id="' + p.marketId + '" data-side="' + p.side + '">Close position</button></td></tr>';
  }).join("");
  return '<p class="subtext">Positions are marked at simulated bid prices, after estimated slippage and closing fees. Emergency stop still allows risk-reducing closes.</p>' +
    '<div class="grid4">' + statCard("Realized P&L", signed(s.realized), "Closed trades", s.realized >= 0 ? "positive" : "negative") +
    statCard("Unrealized P&L", signed(s.unrealized), "Current bid-side marks", s.unrealized >= 0 ? "positive" : "negative") +
    statCard("Position cost", money(s.exposure), "Including entry fees") +
    statCard("Open positions", String(state.positions.length), "Maximum " + state.settings.maxPositions) + '</div>' +
    '<section class="panel"><div class="panel-head"><h2>Open paper positions</h2><button class="button small" data-view="markets">Explore markets</button></div>' +
    '<div class="table-scroll"><table><thead><tr><th>Market</th><th>Side</th><th>Shares</th><th>Cost/share</th><th>Exit price</th><th>Unrealized P&L</th><th></th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="7"><div class="empty">No open paper positions yet. Start with a simulated market.</div></td></tr>') +
    '</tbody></table></div></section>';
}

function renderOrders() {
  const rows = state.orders.map(o => '<tr><td>' + dateText(o.at) + '</td><td><span class="pill">' + o.action + '</span></td>' +
    '<td>' + escapeHTML(o.marketId) + '</td><td>' + o.side + '</td><td>' + o.shares.toFixed(3) + '</td>' +
    '<td>' + money(o.price) + '</td><td>' + money(o.fee) + '</td><td>' + escapeHTML(o.source) + '</td></tr>').join("");
  return '<section class="panel"><div class="panel-head"><div><h2>Paper order history</h2><div class="sub">' + state.orders.length + ' simulated executions</div></div><button class="button small" data-action="export-orders">Export CSV</button></div>' +
    '<div class="table-scroll"><table><thead><tr><th>Time</th><th>Action</th><th>Market</th><th>Side</th><th>Shares</th><th>Price</th><th>Fee</th><th>Source</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="8"><div class="empty">No orders placed yet.</div></td></tr>') +
    '</tbody></table></div></section>';
}

function renderActivity() {
  return '<section class="panel"><div class="panel-head"><div><h2>Activity and safety log</h2><div class="sub">' + state.events.length + ' events · Stored locally</div></div><button class="button small" data-action="export-events">Export CSV</button></div>' +
    recentActivity(200) + '</section>';
}

function riskInput(key, label, help, step = "1") {
  return '<div><label class="field-label" for="r-' + key + '">' + label + '</label><input class="field" type="number" id="r-' + key + '" value="' + state.settings[key] + '" step="' + step + '" min="0"><div class="field-help">' + help + '</div></div>';
}

function meter(label, current, maximum, display) {
  const width = Math.max(0, Math.min(100, current / Math.max(0.00001, maximum) * 100));
  return '<div class="meter-row"><div class="meter-label"><span>' + label + '</span><strong>' + display + '</strong></div><div class="meter"><i style="width:' + width.toFixed(1) + '%"></i></div></div>';
}

function renderRisk() {
  const s = stats(state);
  const r = state.settings;
  return '<p class="subtext">Local risk checks apply before every simulated buy. These are not production-grade server-side trading controls.</p>' +
    '<div class="grid2"><section class="panel"><div class="panel-head"><div><h2>Execution guardrails</h2><div class="sub">Edit and save limits for future paper orders</div></div><span class="pill">PAPER ONLY</span></div><div class="form-section"><div class="form-grid">' +
    riskInput("maxStake", "Maximum order stake ($)", "Per new purchase") +
    riskInput("maxPerMarket", "Maximum market exposure ($)", "Includes entry fees") +
    riskInput("maxExposure", "Maximum total exposure ($)", "All open positions") +
    riskInput("maxPositions", "Maximum open positions", "Distinct market/outcome positions") +
    riskInput("maxDailyLoss", "Session loss stop ($)", "Blocks new entries after losses") +
    riskInput("minCash", "Minimum cash reserve ($)", "Must remain after fees") +
    riskInput("maxOrdersPerHour", "Max buys per hour", "Manual and automated combined") +
    riskInput("cooldownMinutes", "Market cooldown (minutes)", "Between buys in same market") +
    riskInput("minEdgePP", "Bot minimum net edge (pp)", "Requires your own forecast", "0.1") +
    riskInput("maxSpreadPP", "Maximum spread (pp)", "Synthetic bid/ask difference", "0.1") +
    riskInput("minVolume24h", "Minimum demo volume ($)", "Synthetic market-volume filter") +
    riskInput("feePct", "Estimated fee (%)", "Applied on entry and exit", "0.1") +
    riskInput("slippagePct", "Estimated slippage (%)", "Applied to simulated prices", "0.1") +
    '</div><h3 style="margin-top:20px">Allowed categories</h3><div class="checks">' +
    ["Crypto", "Macro", "Technology", "World"].map(c => '<label><input type="checkbox" data-risk-category="' + c + '" ' + (r.categories.includes(c) ? "checked" : "") + '> ' + c + '</label>').join("") +
    '</div><div class="notice">Mandatory: no leverage, no real exchange orders, explicit forecasts for bot trades, stale quote rejection, hourly order caps, emergency stop and no automatic restart after a page reload.</div>' +
    '<button class="button primary" data-action="save-risk">Save risk settings</button></div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Safety monitor</h2><div class="sub">Current session utilization</div></div></div><div class="panel-body">' +
    meter("Total exposure", s.exposure, r.maxExposure, money(s.exposure) + " / " + money(r.maxExposure)) +
    meter("Session loss", s.loss, r.maxDailyLoss, money(s.loss) + " / " + money(r.maxDailyLoss)) +
    meter("Orders in last hour", s.buysLastHour, r.maxOrdersPerHour, s.buysLastHour + " / " + r.maxOrdersPerHour) +
    meter("Open positions", state.positions.length, r.maxPositions, state.positions.length + " / " + r.maxPositions) +
    '<div class="notice"><strong>Emergency stop: ' + (state.emergency ? "ENGAGED" : "Not engaged") + '</strong><br>' +
    (state.emergency ? "All new paper buys are blocked. Existing positions may be closed." : "New orders are permitted only when all risk checks pass.") + '</div>' +
    (state.emergency ? '<label class="field-label" for="rearm-text">Type RESET to re-arm</label><input id="rearm-text" class="field" placeholder="RESET"><div class="actions"><button class="button" data-action="rearm">Re-arm paper engine</button></div>' :
      '<button class="button danger" data-action="emergency">Engage emergency stop</button>') +
    '<div class="notice"><strong>Reset entire paper account</strong><br>Deletes virtual positions, forecasts, orders and local history. Enter RESET SESSION below.</div>' +
    '<input class="field" id="reset-text" placeholder="RESET SESSION"><div class="actions"><button class="button danger" data-action="reset-session">Reset paper session</button></div>' +
    '<div class="notice">Persistence: ' + (storageOK ? "Browser localStorage is available." : "Local storage unavailable; changes may be lost on reload.") + ' Export orders and logs before clearing browser data.</div>' +
    '</div></section></div>';
}

function render() {
  const titles = { overview: "Overview", markets: "Market scanner", positions: "Positions", orders: "Order history", activity: "Activity log", risk: "Risk controls" };
  $("#page-title").textContent = titles[view];
  document.querySelectorAll(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  const badge = $("#bot-badge");
  badge.textContent = state.emergency ? "● EMERGENCY STOP" : "● BOT " + state.botStatus.toUpperCase();
  badge.className = "badge " + (state.emergency ? "halted" : state.botStatus === "running" ? "running" : "");
  $("#bot-toggle").textContent = state.botStatus === "running" ? "Ⅱ Pause bot" : "▶ Start bot";
  $("#bot-toggle").disabled = state.emergency;
  const pages = {
    overview: renderOverview, markets: renderMarkets, positions: renderPositions,
    orders: renderOrders, activity: renderActivity, risk: renderRisk
  };
  $("#content").innerHTML = pages[view]();
}

function showMarket(id) {
  const m = getMarket(state, id);
  if (!m) return;
  activeMarket = id;
  const f = state.forecasts[id];
  const q = quote(m, selectedSide, state.settings);
  const edge = edgePP(state, m, selectedSide);
  $("#modal").innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Market details">' +
    '<div class="modal-head"><div><div class="eyebrow">SYNTHETIC MARKET</div><h2 style="margin-top:6px">Market detail</h2></div><button class="button small" data-action="dismiss">✕ Close</button></div>' +
    '<div class="modal-market">' + escapeHTML(m.title) + '<div class="market-id">' + m.id + ' · ' + m.category + ' · Demo volume ' + compact(m.volume24h) + '</div></div>' +
    '<div class="section-title">YOUR INDEPENDENT PROBABILITY ESTIMATE</div>' +
    '<label class="field-label" for="fair-pct">Fair YES probability (%)</label><input class="field" id="fair-pct" type="number" min="1" max="99" step="0.1" placeholder="e.g. 65" value="' + (f ? (f.fairYes * 100).toFixed(1) : "") + '">' +
    '<div class="field-help">No AI model is supplied. You must enter your own estimate before the bot can trade.</div>' +
    '<label class="field-label" for="forecast-note" style="margin-top:12px">Reasoning / notes</label><textarea id="forecast-note" maxlength="1000" placeholder="Why do you think this probability is fair?">' + escapeHTML(f?.note || "") + '</textarea>' +
    '<div class="actions"><button class="button" data-action="save-forecast">Save forecast</button>' +
    (f ? '<button class="button ghost" data-action="remove-forecast">Remove forecast</button>' : "") + '</div>' +
    '<div class="section-title">SIMULATED ORDER TICKET</div>' +
    '<div class="actions"><button class="button ' + (selectedSide === "YES" ? "primary" : "") + '" data-action="side" data-side="YES">Buy YES</button>' +
    '<button class="button ' + (selectedSide === "NO" ? "primary" : "") + '" data-action="side" data-side="NO">Buy NO</button></div>' +
    '<label class="field-label" for="stake" style="margin-top:14px">Virtual investment ($)</label><input class="field" id="stake" type="number" min="1" step="0.01" value="' + Math.min(50, state.settings.maxStake) + '">' +
    '<div class="ticket"><div class="ticket-row"><span>Estimated ask + slippage</span><strong>' + money(q.buyPrice) + '</strong></div>' +
    '<div class="ticket-row"><span>Current YES probability</span><strong>' + pct(m.yes) + '</strong></div>' +
    '<div class="ticket-row"><span>Your estimated net edge</span><strong>' + (edge === null ? "Not scored" : edge.toFixed(2) + " pp") + '</strong></div>' +
    '<div class="ticket-row"><span>Fees</span><strong>' + state.settings.feePct + '%</strong></div>' +
    '<div class="ticket-row"><span>Estimated virtual shares</span><strong id="ticket-shares">—</strong></div>' +
    '<div class="ticket-row"><span>Cash required</span><strong id="ticket-total">—</strong></div></div>' +
    '<div class="error" id="ticket-error"></div><button class="button primary" style="width:100%;padding:13px" data-action="buy">Confirm paper BUY ' + selectedSide + '</button>' +
    '<div class="field-help" style="text-align:center;margin-top:12px">No actual funds, wallets or exchange orders.</div></div>';
  $("#modal").hidden = false;
  updateTicket();
}

function updateTicket() {
  const m = getMarket(state, activeMarket);
  const stake = Number($("#stake")?.value);
  if (!m) return;
  const q = quote(m, selectedSide, state.settings);
  const error = validateBuy(state, m, selectedSide, stake);
  $("#ticket-error").textContent = error;
  $("#ticket-shares").textContent = Number.isFinite(stake) && stake > 0 ? (stake / q.buyPrice).toFixed(3) : "—";
  $("#ticket-total").textContent = Number.isFinite(stake) && stake > 0 ? money(stake * (1 + q.feeRate)) : "—";
  const button = $('[data-action="buy"]');
  button.disabled = !!error;
}

function closeModal() { $("#modal").hidden = true; $("#modal").innerHTML = ""; activeMarket = null; }

function downloadCSV(name, rows) {
  if (!rows.length) return toast("Nothing to export yet.");
  const headers = Object.keys(rows[0]);
  const csvCell = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const content = [headers.map(csvCell).join(",")].concat(rows.map(row => headers.map(h => csvCell(row[h])).join(","))).join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener("click", e => {
  const nav = e.target.closest("[data-view]");
  if (nav) { view = nav.dataset.view; render(); return; }
  const f = e.target.closest("[data-filter]");
  if (f) { filter = f.dataset.filter; render(); return; }
  const control = e.target.closest("[data-action]");
  if (!control) return;
  const action = control.dataset.action;
  if (action === "market") { selectedSide = "YES"; showMarket(control.dataset.id); }
  else if (action === "watch") {
    const id = control.dataset.id;
    state.watchlist = state.watchlist.includes(id) ? state.watchlist.filter(x => x !== id) : [...state.watchlist, id];
    persist(); render();
  }
  else if (action === "dismiss") closeModal();
  else if (action === "side") { selectedSide = control.dataset.side; showMarket(activeMarket); }
  else if (action === "save-forecast") {
    const value = Number($("#fair-pct").value);
    if (!Number.isFinite(value) || value <= 0 || value >= 100) return toast("Enter a fair YES probability between 0 and 100.");
    state.forecasts[activeMarket] = {
      fairYes: value / 100,
      note: $("#forecast-note").value.trim().slice(0, 1000),
      updatedAt: Date.now()
    };
    logEvent(state, "system", "Forecast saved for " + activeMarket + ": YES " + value.toFixed(1) + "%.");
    persist(); render(); showMarket(activeMarket); toast("Forecast saved.");
  }
  else if (action === "remove-forecast") {
    delete state.forecasts[activeMarket];
    logEvent(state, "system", "Forecast removed for " + activeMarket);
    persist(); render(); showMarket(activeMarket); toast("Forecast removed.");
  }
  else if (action === "buy") {
    const stake = Number($("#stake").value);
    const result = executeBuy(state, activeMarket, selectedSide, stake);
    if (!result.ok) return toast(result.error);
    closeModal(); setState(result.state); toast("Paper BUY filled: " + selectedSide + " " + money(stake));
  }
  else if (action === "close") {
    if (!confirm("Close this virtual position at the current synthetic bid?")) return;
    const result = executeClose(state, control.dataset.id, control.dataset.side);
    if (!result.ok) return toast(result.error);
    setState(result.state); toast("Paper position closed.");
  }
  else if (action === "toggle-bot") {
    if (state.emergency) return toast("Emergency stop is engaged.");
    const next = structuredClone(state);
    if (next.botStatus === "running") {
      next.botStatus = "paused";
      logEvent(next, "system", "Paper bot paused by user.");
    } else {
      if (stats(next).loss >= next.settings.maxDailyLoss) return toast("Session loss limit reached.");
      next.botStatus = "running";
      logEvent(next, "system", "Paper bot started. Foreground scans run every 10 seconds.");
    }
    setState(next);
  }
  else if (action === "emergency") {
    if (state.emergency) return;
    const next = structuredClone(state);
    next.emergency = true; next.botStatus = "stopped";
    logEvent(next, "stop", "EMERGENCY STOP engaged. All new paper buys blocked.");
    setState(next); toast("Emergency stop engaged.");
  }
  else if (action === "rearm") {
    if ($("#rearm-text")?.value !== "RESET") return toast("Type RESET exactly to re-arm.");
    const next = structuredClone(state);
    next.emergency = false; next.botStatus = "stopped";
    logEvent(next, "system", "Emergency stop re-armed. Bot remains stopped.");
    setState(next); toast("Paper engine re-armed.");
  }
  else if (action === "save-risk") {
    const next = structuredClone(state);
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (key === "categories") continue;
      const el = $("#r-" + key);
      if (!el || el.value.trim() === "") return toast("All risk fields require a value.");
      next.settings[key] = Number(el.value);
    }
    next.settings.categories = [...document.querySelectorAll("[data-risk-category]:checked")].map(el => el.dataset.riskCategory);
    const errors = validateSettings(next.settings);
    if (errors.length) return toast(errors[0]);
    logEvent(next, "system", "Risk settings updated.");
    if (stats(next).loss >= next.settings.maxDailyLoss && next.botStatus === "running") {
      next.botStatus = "paused";
      logEvent(next, "stop", "Bot paused after risk settings update.");
    }
    setState(next); toast("Risk settings saved.");
  }
  else if (action === "reset-session") {
    if ($("#reset-text")?.value !== "RESET SESSION") return toast("Type RESET SESSION to confirm.");
    if (!confirm("Permanently clear this browser's Axiom paper account and history?")) return;
    setState(createState()); toast("Paper session reset.");
  }
  else if (action === "export-orders") downloadCSV("axiom-paper-orders.csv", state.orders);
  else if (action === "export-events") downloadCSV("axiom-activity-log.csv", state.events);
});

document.addEventListener("input", e => {
  if (e.target.id === "stake") updateTicket();
  if (e.target.id === "market-search") {
    const input = e.target;
    const cursor = input.selectionStart;
    search = input.value.toLowerCase();
    render();
    const replacement = $("#market-search");
    replacement.focus();
    replacement.setSelectionRange(cursor, cursor);
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#modal").hidden) closeModal();
});

setInterval(() => {
  state = updatePrices(state);
  tickCount++;
  if (tickCount % 2 === 0 && state.botStatus === "running") {
    state = runBotScan(state);
  }
  persist();
  if ($("#modal").hidden && view !== "risk") {
    const active = document.activeElement;
    if (!active || active.id !== "market-search") render();
  } else if (!$("#modal").hidden) updateTicket();
}, 5000);

persist();
render();
