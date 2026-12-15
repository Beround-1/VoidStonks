import { test } from "node:test";
import assert from "node:assert/strict";
import { marketStats, damage } from "../deploy/js/utils/intel_math.js";

test("market separates point prices from full volume periods", () => {
  const history = Array(31).fill([50, 20]);
  history[0] = [75, 40];
  const coverage = history.map(() => true);
  const result = marketStats(history, coverage);
  assert.equal(result.month, 50);
  assert.equal(result.surge, 2);
  assert.equal(result.week, 160);
  coverage[4] = false;
  assert.equal(marketStats(history, coverage).week, null);
  assert.equal(marketStats(history.slice(0, 30), coverage).month, null);
});
test("reload replaces the gap between magazines", () => {
  const gun = { base: 100, crit: 0, multi: 2, rate: 2, mag: 2, reload: 2 };
  const target = { hp: 300, armor: 0, buff: 0, head: 1 };
  assert.equal(damage(gun, {}, target).time, 2.5);
  assert.equal(damage(gun, {}, { ...target, armor: 300 }).shots, 6);
  assert.equal(damage(gun, {}, { ...target, hp: 100 }).time, 0);
});
import { alerts } from "../self-host/alerts.mjs";
test("alerts trigger once until price recovers", async () => {
  const book = { at: Date.now(), ask: 10 },
    memory = {},
    feed = { books: { data: { "test:0": book } } };
  const env = { INTEL_RULES: JSON.stringify({ "test:0": { low: 11 } }), TELEGRAM_CHAT: "1", TELEGRAM_TOKEN: "123:mock" };
  let count = 0;
  for (const price of [10, 10, 15, 10]) {
    book.ask = price;
    await alerts(feed, memory, env, async () => {
      count++;
      return { ok: true };
    });
  }
  assert.equal(count, 2);
});
