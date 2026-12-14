import assert from "node:assert/strict";
import test from "node:test";
import { buildBaroMarket } from "../deploy/js/services/farms/baro_market.service.js";

function example(asOf = "2026-12-13") {
  const days = {};
  const visits = ["2026-10-02", "2026-10-16", "2026-11-06", "2026-12-11"];
  for (const visit of visits) {
    for (const offset of [-3, -2, -1, 0, 1, 2, 3, 7, 8]) {
      const day = new Date(Date.parse(visit) + offset * 86400000).toISOString().slice(0, 10);
      if (day > asOf) continue;
      const price = offset === 0 ? 1 : offset > 0 && offset <= 3 ? 30 : 50;
      days[day] = [["mod", 0, price, 5], ["mod", 10, 100, 5], ["sparse", null, 80, 1]];
    }
  }
  return buildBaroMarket({ asOf, days, inventory: [
    { id: "mod", slug: "primed_example", visits },
    { id: "sparse", slug: "sparse", visits },
  ] });
}

test("keeps mod ranks separate and excludes incomplete events and arrival-day prices", () => {
  const { rows, backtest } = example();
  const unranked = rows.find(row => row.rank === 0);
  assert.equal(unranked.editions.length, 3);
  assert.equal(unranked.typical, -40);
  assert.equal(unranked.recovery, 3);
  assert.equal(unranked.repeatedDrop, true);
  assert.equal(rows.find(row => row.rank === 10).typical, 0);
  assert.equal(rows.find(row => row.rank === 10).recoverySamples, 0);
  assert.equal(rows.find(row => row.id === "sparse").now, null);
  assert.deepEqual(backtest, { signals: 1, hits: 1 });
});

test("requires two completed visits before checking the next visit", () => {
  const { rows, backtest } = example("2026-10-19");
  assert.equal(rows[0].editions.length, 2);
  assert.deepEqual(backtest, { signals: 0, hits: 0 });
});
