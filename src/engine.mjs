/**
 * AXIOM pure paper-trading engine.
 * All market prices and volumes in this version are synthetic.
 * There is no external market connection or real-money order path.
 */

export const STORAGE_KEY = "axiom-paper-terminal-v1";

export const DEFAULT_SETTINGS = Object.freeze({
  maxStake: 100,
  maxPerMarket: 250,
  maxExposure: 2000,
  maxPositions: 6,
  maxDailyLoss: 150,
  minCash: 500,
  maxOrdersPerHour: 4,
  cooldownMinutes: 15,
  minEdgePP: 4,
  maxSpreadPP: 2,
  minVolume24h: 50000,
  feePct: 0.2,
  slippagePct: 0.3,
  categories: ["Crypto", "Macro", "Technology", "World"]
});

export const SEED_MARKETS = Object.freeze([
  { id: "BTC-A", title: "Will hypothetical BTC index exceed 120,000 in 2027?", category: "Crypto", yes: 0.62, volume24h: 1850000, expiry: "2027-12-31" },
  { id: "ETH-B", title: "Will hypothetical ETH index exceed 6,000 in 2027?", category: "Crypto", yes: 0.35, volume24h: 920000, expiry: "2027-12-31" },
  { id: "FED-C", title: "Will a hypothetical central bank cut rates twice in 2027?", category: "Macro", yes: 0.48, volume24h: 770000, expiry: "2027-12-31" },
  { id: "AI-D", title: "Will a hypothetical AI benchmark reach a new milestone?", category: "Technology", yes: 0.73, volume24h: 510000, expiry: "2027-10-31" },
  { id: "SPACE-E", title: "Will a hypothetical private lunar mission launch in 2027?", category: "World", yes: 0.27, volume24h: 310000, expiry: "2027-12-31" },
  { id: "INF-F", title: "Will hypothetical annual inflation finish below 2.5%?", category: "Macro", yes: 0.41, volume24h: 640000, expiry: "2027-12-31" },
  { id: "ROBOT-G", title: "Will a hypothetical robotics firm unveil a new platform?", category: "Technology", yes: 0.57, volume24h: 390000, expiry: "2027-11-30" },
  { id: "BTC-H", title: "Will hypothetical BTC index exceed 160,000 in 2027?", category: "Crypto", yes: 0.24, volume24h: 1250000, expiry: "2027-12-31" }
]);

const copy = value => structuredClone(value);
const finite = value => typeof value === "number" && Number.isFinite(value);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = value => Math.round((value + Number.EPSILON) * 1e8) / 1e8;

export function createState(now = Date.now()) {
  return {
    version: 1,
    startCash: 10000,
    cash: 10000,
    realized: 0,
    positions: [],
    orders: [],
    forecasts: {},
    watchlist: [],
    events: [{ at: now, type: "system", message: "Paper account initialized with $10,000 virtual cash." }],
    history: [{ at: now, equity: 10000 }],
    markets: SEED_MARKETS.map(m => ({ ...m, updatedAt: now })),
    settings: copy(DEFAULT_SETTINGS),
    botStatus: "stopped",
    emergency: false,
    scans: 0,
    lastScanAt: null,
    lastBotKeys: {},
    lastRejectKey: "",
    peakEquity: 10000
  };
}

export function hydrateState(raw, now = Date.now()) {
  if (!raw || raw.version !== 1 || !finite(raw.cash) || !Array.isArray(raw.positions) ||
      !Array.isArray(raw.orders) || !Array.isArray(raw.markets)) return createState(now);
  const base = createState(now);
  const s = { ...base, ...raw, settings: { ...base.settings, ...(raw.settings || {}) } };
  s.forecasts = raw.forecasts && typeof raw.forecasts === "object" ? raw.forecasts : {};
  s.watchlist = Array.isArray(raw.watchlist) ? raw.watchlist : [];
  s.events = Array.isArray(raw.events) ? raw.events : base.events;
  s.history = Array.isArray(raw.history) && raw.history.length ? raw.history : base.history;
  s.lastBotKeys = raw.lastBotKeys && typeof raw.lastBotKeys === "object" ? raw.lastBotKeys : {};
  if (s.botStatus === "running") {
    s.botStatus = "paused";
    logEvent(s, "system", "Bot paused after page reload. Start it explicitly to resume.");
  }
  return s;
}

export function logEvent(state, type, message, now = Date.now()) {
  state.events.unshift({ at: now, type, message });
  state.events = state.events.slice(0, 200);
}

export function getMarket(state, id) {
  return state.markets.find(m => m.id === id);
}

export function quote(market, side, settings) {
  const base = side === "YES" ? market.yes : 1 - market.yes;
  const ask = clamp(base + 0.008, 0.02, 0.98);
  const bid = clamp(base - 0.008, 0.01, 0.97);
  const slippage = settings.slippagePct / 100;
  const feeRate = settings.feePct / 100;
  return {
    ask,
    bid,
    spreadPP: (ask - bid) * 100,
    buyPrice: clamp(ask * (1 + slippage), 0.01, 0.99),
    sellPrice: Math.max(0, bid * (1 - slippage)),
    feeRate
  };
}

export function edgePP(state, market, side) {
  const forecast = state.forecasts[market.id];
  if (!forecast || !finite(forecast.fairYes)) return null;
  const fair = side === "YES" ? forecast.fairYes : 1 - forecast.fairYes;
  const q = quote(market, side, state.settings);
  return (fair - q.buyPrice * (1 + q.feeRate)) * 100;
}

export function positionMark(state, position) {
  const market = getMarket(state, position.marketId);
  if (!market) return 0;
  const q = quote(market, position.side, state.settings);
  return position.shares * q.sellPrice * (1 - q.feeRate);
}

export function stats(state, now = Date.now()) {
  const positionsValue = state.positions.reduce((sum, p) => sum + positionMark(state, p), 0);
  const exposure = state.positions.reduce((sum, p) => sum + p.cost, 0);
  const equity = state.cash + positionsValue;
  const buysLastHour = state.orders.filter(o => o.action === "BUY" && now - o.at < 3600000 && now >= o.at).length;
  return {
    equity,
    positionsValue,
    exposure,
    pnl: equity - state.startCash,
    realized: state.realized,
    unrealized: state.positions.reduce((sum, p) => sum + positionMark(state, p) - p.cost, 0),
    loss: Math.max(0, state.startCash - equity),
    drawdownPct: state.peakEquity > 0 ? Math.max(0, (state.peakEquity - equity) / state.peakEquity * 100) : 0,
    buysLastHour
  };
}

export function validateSettings(settings) {
  const fields = {
    maxStake: [1, 1000], maxPerMarket: [1, 5000], maxExposure: [1, 20000],
    maxPositions: [1, 25], maxDailyLoss: [1, 5000], minCash: [0, 100000],
    maxOrdersPerHour: [1, 30], cooldownMinutes: [1, 1440],
    minEdgePP: [1, 50], maxSpreadPP: [0.1, 10],
    minVolume24h: [1000, 1000000000], feePct: [0, 10], slippagePct: [0, 10]
  };
  const errors = [];
  for (const [key, bounds] of Object.entries(fields)) {
    if (!finite(settings[key]) || settings[key] < bounds[0] || settings[key] > bounds[1])
      errors.push(key + " must be between " + bounds[0] + " and " + bounds[1]);
  }
  for (const key of ["maxPositions", "maxOrdersPerHour", "cooldownMinutes"]) {
    if (!Number.isInteger(settings[key])) errors.push(key + " must be a whole number");
  }
  if (settings.maxStake > settings.maxPerMarket) errors.push("Max stake cannot exceed max per-market exposure");
  if (settings.maxPerMarket > settings.maxExposure) errors.push("Per-market exposure cannot exceed total exposure");
  if (!Array.isArray(settings.categories) || settings.categories.length === 0)
    errors.push("At least one category must be enabled");
  return errors;
}

export function validateBuy(state, market, side, stake, source = "MANUAL", now = Date.now()) {
  const s = state.settings;
  const st = stats(state, now);
  if (state.emergency) return "Emergency stop is engaged";
  if (!market || !["YES", "NO"].includes(side)) return "Invalid market or outcome";
  if (!finite(stake) || stake <= 0 || Math.round(stake * 100) !== stake * 100 &&
      Math.abs(Math.round(stake * 100) - stake * 100) > 0.000001) return "Stake must be a positive dollar amount with at most two decimals";
  if (stake > s.maxStake) return "Maximum order stake exceeded";
  if (!s.categories.includes(market.category)) return "Market category is disabled";
  if (market.volume24h < s.minVolume24h) return "Market volume below minimum";
  if (new Date(market.expiry + "T23:59:59Z").getTime() - now < 86400000) return "Market is too close to closing";
  if (now - market.updatedAt > 60000 || now < market.updatedAt - 5000) return "Quote is stale";
  const q = quote(market, side, s);
  if (q.spreadPP > s.maxSpreadPP + 0.000001) return "Spread exceeds limit";
  if (st.loss >= s.maxDailyLoss) return "Session loss limit reached";
  if (st.buysLastHour >= s.maxOrdersPerHour) return "Hourly order limit reached";
  const total = stake * (1 + q.feeRate);
  if (state.cash - total < s.minCash - 0.000001) return "Minimum cash reserve would be breached";
  if (st.exposure + total > s.maxExposure + 0.000001) return "Total exposure limit exceeded";
  const existing = state.positions.find(p => p.marketId === market.id && p.side === side);
  const opposite = state.positions.find(p => p.marketId === market.id && p.side !== side);
  if (opposite) return "Close opposite outcome before buying";
  if (!existing && state.positions.length >= s.maxPositions) return "Open-position limit reached";
  const eventCost = state.positions.filter(p => p.marketId === market.id).reduce((n, p) => n + p.cost, 0);
  if (eventCost + total > s.maxPerMarket + 0.000001) return "Per-market exposure limit exceeded";
  const recent = state.orders.find(o => o.action === "BUY" && o.marketId === market.id &&
    now >= o.at && now - o.at < s.cooldownMinutes * 60000);
  if (recent) return "Market cooldown is active";
  if (source === "BOT") {
    if (!state.forecasts[market.id]) return "No user forecast";
    const edge = edgePP(state, market, side);
    if (edge === null || edge < s.minEdgePP) return "Net forecast edge below minimum";
  }
  return "";
}

export function snapshot(state, now = Date.now()) {
  const value = stats(state, now).equity;
  state.peakEquity = Math.max(state.peakEquity, value);
  state.history.push({ at: now, equity: round(value) });
  state.history = state.history.slice(-160);
}

export function executeBuy(state, marketId, side, stake, source = "MANUAL", now = Date.now()) {
  const market = getMarket(state, marketId);
  const error = validateBuy(state, market, side, stake, source, now);
  if (error) return { ok: false, error, state };
  const next = copy(state);
  const q = quote(market, side, next.settings);
  const shares = stake / q.buyPrice;
  const fee = stake * q.feeRate;
  const total = stake + fee;
  next.cash = round(next.cash - total);
  const existing = next.positions.find(p => p.marketId === marketId && p.side === side);
  if (existing) {
    existing.shares = round(existing.shares + shares);
    existing.cost = round(existing.cost + total);
  } else {
    next.positions.push({ marketId, side, shares: round(shares), cost: round(total), openedAt: now });
  }
  next.orders.unshift({
    id: "P-" + now + "-" + (next.orders.length + 1),
    at: now, action: "BUY", marketId, side, source,
    stake: round(stake), shares: round(shares), price: q.buyPrice,
    fee: round(fee), proceeds: 0, realized: 0
  });
  logEvent(next, "trade", source + " paper BUY " + side + " / " + marketId + " / $" + stake.toFixed(2), now);
  snapshot(next, now);
  return { ok: true, state: next };
}

export function executeClose(state, marketId, side, now = Date.now()) {
  const position = state.positions.find(p => p.marketId === marketId && p.side === side);
  const market = getMarket(state, marketId);
  if (!position || !market) return { ok: false, error: "Position not found", state };
  const next = copy(state);
  const q = quote(market, side, next.settings);
  const gross = position.shares * q.sellPrice;
  const fee = gross * q.feeRate;
  const proceeds = gross - fee;
  const realized = proceeds - position.cost;
  next.cash = round(next.cash + proceeds);
  next.realized = round(next.realized + realized);
  next.positions = next.positions.filter(p => !(p.marketId === marketId && p.side === side));
  next.orders.unshift({
    id: "P-" + now + "-" + (next.orders.length + 1),
    at: now, action: "CLOSE", marketId, side, source: "MANUAL",
    stake: 0, shares: position.shares, price: q.sellPrice,
    fee: round(fee), proceeds: round(proceeds), realized: round(realized)
  });
  logEvent(next, "trade", "Paper CLOSE " + side + " / " + marketId + " / realized $" + realized.toFixed(2), now);
  snapshot(next, now);
  return { ok: true, state: next };
}

export function updatePrices(state, now = Date.now(), random = Math.random) {
  const next = copy(state);
  next.markets = next.markets.map(m => ({
    ...m,
    yes: round(clamp(m.yes + (random() - 0.5) * 0.024, 0.04, 0.96)),
    updatedAt: now
  }));
  snapshot(next, now);
  return next;
}

export function runBotScan(state, now = Date.now()) {
  if (state.botStatus !== "running" || state.emergency) return state;
  let next = copy(state);
  next.scans++;
  next.lastScanAt = now;
  const st = stats(next, now);
  if (st.loss >= next.settings.maxDailyLoss) {
    next.botStatus = "paused";
    logEvent(next, "stop", "Bot paused: session loss limit reached", now);
    return next;
  }
  const candidates = next.markets
    .filter(m => next.forecasts[m.id])
    .flatMap(m => ["YES", "NO"].map(side => ({ m, side, edge: edgePP(next, m, side) })))
    .filter(x => x.edge !== null && x.edge >= next.settings.minEdgePP)
    .sort((a, b) => b.edge - a.edge);
  for (const c of candidates) {
    const forecast = next.forecasts[c.m.id];
    const key = c.m.id + ":" + c.side + ":" + forecast.updatedAt;
    if (next.lastBotKeys[key]) continue;
    const stake = Math.min(next.settings.maxStake, 60);
    const result = executeBuy(next, c.m.id, c.side, stake, "BOT", now);
    if (result.ok) {
      next = result.state;
      next.lastBotKeys[key] = true;
      return next;
    }
  }
  return next;
}
