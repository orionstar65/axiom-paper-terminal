import test from "node:test";
import assert from "node:assert/strict";
import {
  createState, hydrateState, getMarket, stats, quote, edgePP,
  validateSettings, validateBuy, executeBuy, executeClose, runBotScan
} from "../src/engine.mjs";

const NOW = Date.parse("2026-10-28T12:00:00Z");
const fresh = () => createState(NOW);
const id = "BTC-A";

test("initial account has 10000 virtual dollars and no positions", () => {
  const s = fresh();
  assert.equal(s.cash, 10000);
  assert.equal(stats(s, NOW).equity, 10000);
  assert.equal(s.positions.length, 0);
  assert.equal(s.botStatus, "stopped");
});

test("manual paper buy updates cash, shares and order history", () => {
  const s = fresh();
  const result = executeBuy(s, id, "YES", 50, "MANUAL", NOW);
  assert.equal(result.ok, true);
  assert.ok(result.state.cash < 9950);
  assert.ok(result.state.positions[0].shares > 0);
  assert.equal(result.state.orders[0].action, "BUY");
  assert.equal(s.positions.length, 0, "original state stays unchanged");
});

test("mark-to-market uses bid rather than ask", () => {
  const s = fresh();
  const result = executeBuy(s, id, "YES", 50, "MANUAL", NOW);
  const q = quote(getMarket(s, id), "YES", s.settings);
  assert.ok(q.bid < q.ask);
  assert.ok(stats(result.state, NOW).equity < 10000);
});

test("close settles realized profit or loss and removes position", () => {
  const bought = executeBuy(fresh(), id, "YES", 50, "MANUAL", NOW).state;
  const result = executeClose(bought, id, "YES", NOW + 1000);
  assert.equal(result.ok, true);
  assert.equal(result.state.positions.length, 0);
  assert.equal(result.state.orders.length, 2);
  assert.ok(result.state.realized < 0);
  assert.ok(Math.abs(result.state.cash - (10000 + result.state.realized)) < 0.00001);
});

test("emergency stop rejects new buys", () => {
  const s = fresh(); s.emergency = true;
  assert.match(validateBuy(s, getMarket(s, id), "YES", 50, "MANUAL", NOW), /Emergency/);
});

test("emergency stop still allows risk-reducing close", () => {
  const s = executeBuy(fresh(), id, "YES", 50, "MANUAL", NOW).state;
  s.emergency = true;
  assert.equal(executeClose(s, id, "YES", NOW + 1000).ok, true);
});

test("maximum order stake is enforced", () => {
  const s = fresh();
  assert.match(validateBuy(s, getMarket(s, id), "YES", 150, "MANUAL", NOW), /Maximum order/);
});

test("cash reserve is enforced", () => {
  const s = fresh(); s.settings.minCash = 9990;
  assert.match(validateBuy(s, getMarket(s, id), "YES", 50, "MANUAL", NOW), /reserve/);
});

test("category restriction is enforced", () => {
  const s = fresh(); s.settings.categories = ["Macro"];
  assert.match(validateBuy(s, getMarket(s, id), "YES", 50, "MANUAL", NOW), /category/);
});

test("stale quotes are rejected", () => {
  const s = fresh(); getMarket(s, id).updatedAt = NOW - 70000;
  assert.match(validateBuy(s, getMarket(s, id), "YES", 50, "MANUAL", NOW), /stale/);
});

test("market cooldown blocks repeated entries", () => {
  const s = executeBuy(fresh(), id, "YES", 50, "MANUAL", NOW).state;
  assert.match(validateBuy(s, getMarket(s, id), "YES", 50, "MANUAL", NOW + 1000), /cooldown/);
});

test("bot never trades without a user forecast", () => {
  const s = fresh(); s.botStatus = "running";
  const next = runBotScan(s, NOW);
  assert.equal(next.orders.length, 0);
  assert.equal(next.scans, 1);
});

test("bot can trade an explicit forecast with sufficient net edge", () => {
  const s = fresh(); s.botStatus = "running";
  s.forecasts[id] = { fairYes: 0.9, note: "Test only", updatedAt: NOW };
  const next = runBotScan(s, NOW);
  assert.equal(next.orders.length, 1);
  assert.equal(next.orders[0].source, "BOT");
});

test("bot does not duplicate the same forecast version", () => {
  const s = fresh(); s.botStatus = "running";
  s.forecasts[id] = { fairYes: 0.9, note: "", updatedAt: NOW };
  const once = runBotScan(s, NOW);
  const twice = runBotScan(once, NOW + 1000);
  assert.equal(twice.orders.length, 1);
});

test("hydration pauses an active bot after reload", () => {
  const s = fresh(); s.botStatus = "running";
  const loaded = hydrateState(s, NOW);
  assert.equal(loaded.botStatus, "paused");
});

test("invalid risk settings are rejected", () => {
  const s = fresh();
  s.settings.maxStake = 2000;
  assert.ok(validateSettings(s.settings).length > 0);
});

test("NO edge uses complement of fair YES probability", () => {
  const s = fresh();
  s.forecasts[id] = { fairYes: 0.1, updatedAt: NOW };
  assert.ok(edgePP(s, getMarket(s, id), "NO") > 0);
});
