import test from "node:test";
import assert from "node:assert/strict";
import { briefingPlan, briefingSetCandidates } from "../deploy/js/services/farms/briefing.service.js";
import { state } from "../deploy/js/state.js";

test("briefing counts repeated pieces and subtracts the value of held pieces", () => {
  const sets = { "Sample Prime": ["Blade", "Handle"] };
  const inventory = { Blade: 1, Handle: 1 };
  const prices = new Map([
    ["Sample Prime Set", { week: [42, 100] }],
    ["Blade", { week: [28, 20] }],
    ["Handle", { week: [28, 40] }],
  ]);
  const required = (_set, name) => name === "Blade" ? 2 : 1;
  const [result] = briefingSetCandidates(sets, inventory, prices, required);
  assert.equal(result.missingCost, 20);
  assert.equal(result.held, 60);
  assert.equal(result.advantage, 20);
  assert.equal(result.missing[0].count, 1);
  assert.deepEqual(briefingSetCandidates(sets, {}, prices, required), []);
});

test("briefing respects stock, squad setup time and expiring fissures", () => {
  state.inventory = [{ name: "Lith A1", count: 8 }];
  state.relicStatusDB = { "Lith A1": "active", "Lith A2": "active" };
  state.relicsDatabase = {
    "Lith A1": [{ name: "Part A", rarity: "Rare" }],
    "Lith A2": [{ name: "Part B", rarity: "Rare" }],
  };
  state.refinement = "Rad";
  state.squadSize = 1;
  const history = { rows: [
    { name: "Part A", week: [60, 50], day: [10, 50] },
    { name: "Part B", week: [60, 100], day: [10, 100] },
  ] };
  const expiry = new Date(Date.now() + 11 * 60_000).toISOString();
  const [mission] = [{ tier: "Lith", type: "Capture", node: "Hepit", expiry }];
  const { route } = briefingPlan(history, [mission], { minutes: 40, setup: 5 });
  assert.equal(route.relic, "Lith A1");
  assert.equal(route.rounds, 2);
  assert.ok(Math.abs(route.total - 10) < 1e-8);
});
