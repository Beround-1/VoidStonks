import assert from "node:assert/strict";
import test from "node:test";
import { farmMarketMetrics, loadFarmMarket } from "../deploy/js/services/farms/farm_market.service.js";
import { renderFarmMarket } from "../deploy/js/ui.components/farms/ui_farm_market.js";
import { selectEndgameRows } from "../deploy/js/ui.components/farms/ui_endgame.js";
import { state } from "../deploy/js/state.js";

test("endgame ranks each period separately and searches both market names", () => {
  const weapon = { slug: "rauta_prime_set", name: "Rauta Prime Set", nameRu: "Раута Прайм",
    category: "weapon", day: [40, 80], week: [45, 70] };
  const mod = { slug: "blind_rage", name: "Blind Rage", nameRu: "Слепая ярость",
    category: "mod", day: [1, 90], week: [90, 95] };
  const withoutDay = { slug: "old", name: "Old item", category: "other", day: [0, null], week: [1, 900] };
  const rows = [weapon, mod, withoutDay];
  const filter = { period: "day", category: "all", sort: "sold", query: "" };
  assert.deepEqual(selectEndgameRows(rows, filter), [weapon, mod]);
  assert.deepEqual(selectEndgameRows(rows, { ...filter, period: "week" }), [mod, weapon, withoutDay]);
  assert.deepEqual(selectEndgameRows(rows, { ...filter, sort: "price" }), [mod, weapon]);
  assert.deepEqual(selectEndgameRows(rows, { ...filter, sort: "price", minSales: "3" }), [weapon]);
  assert.deepEqual(selectEndgameRows(rows, { ...filter, query: "ПРАЙМ раута" }), [weapon]);
  assert.deepEqual(selectEndgameRows(rows, { ...filter, category: "mod", query: "blind rage" }), [mod]);
});

test("retries failed history and filters Prime parts by active relics", async (t) => {
  const common = { rank: null, subtype: null, price: 12, volume: 100 };
  const available = { ...common, slug: "test_prime_blueprint", name: "Test Prime Blueprint", prime: true };
  const vaulted = { ...common, slug: "old_prime_blueprint", name: "Old Prime Blueprint", prime: true };
  const all = [available, vaulted, {
    ...common, slug: "example_arcane", name: "Example Arcane", nameRu: "Пример мистификатора",
  }, { ...common, slug: "lith_a1_relic", name: "Lith A1 Relic" }];
  const history = {
    through: "2026-12-12",
    since: "2026-12-06",
    periods: { week: { all, prime: [available, vaulted] } },
  };
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () => {
    return ++attempts === 1 ? new Response(null, { status: 503 }) : Response.json(history);
  });
  assert.equal(await loadFarmMarket(), null);
  const pending = loadFarmMarket();
  assert.equal(loadFarmMarket(), pending);
  assert.deepEqual(await pending, history);

  const period = {};
  const filter = {};
  const results = {};
  const selectors = {
    "[data-market-period]": period, "[data-market-filter]": filter, "[data-market-results]": results,
    "[data-market-sort]": {}, "[data-market-pro]": {},
  };
  globalThis.document = { getElementById: () => ({ querySelector: selector => selectors[selector] }) };
  state.currentLang = "ru";
  state.relicsDatabase = { "Lith A1": [], "Lith B2": [] };
  state.relicStatusDB = { "Lith A1": "active", "Lith B2": "vaulted" };
  state.itemsDatabase = {
    [available.name]: [{ relic: "Lith A1" }],
    [vaulted.name]: [{ relic: "Lith B2" }],
  };

  await renderFarmMarket();
  assert.match(results.innerHTML, /Test Prime Blueprint/);
  assert.match(results.innerHTML, /data-farm-target="Lith A1"/);
  assert.doesNotMatch(results.innerHTML, /Old Prime Blueprint|Example Arcane/);
  filter.value = "all";
  filter.onchange();
  assert.match(results.innerHTML, /Old Prime Blueprint/);
  assert.match(results.innerHTML, />Пример мистификатора<\/a>/);
  assert.match(results.innerHTML, />Реликвия Lith A1<\/a>/);
  assert.match(results.innerHTML, /Где добыть/);
});

test("Pro analytics compare the latest day, price all required set parts and use active fissures", () => {
  const set = "Sample Prime";
  const part = "Sample Prime Blade";
  const other = "Sample Prime Handle";
  state.setsDatabase = { [set]: [part, other] };
  state.primeManifest = [{ name: set, components: [{ name: "Blade", itemCount: 2 }] }];
  state.relicStatusDB = { "Lith A1": "active", "Meso B2": "vaulted" };
  state.itemsDatabase = {
    [part]: [{ relic: "Lith A1", rarity: "Rare" }, { relic: "Meso B2", rarity: "Common" }],
    [other]: [{ relic: "Lith A1", rarity: "Rare" }],
  };
  state.refinement = "Rad";
  state.squadSize = 1;
  const expiry = new Date(Date.now() + 3_600_000).toISOString();
  const prices = [{ name: part, price: 20 }, { name: other, price: 10 }];
  const fissures = [{ tier: "Lith", type: "Capture", expiry }, { tier: "Meso", type: "Capture", expiry }];
  const item = { name: `${set} Set`, prime: true, price: 65, demand: { latest: 80, previousSix: 120 } };
  const result = farmMarketMetrics(prices, fissures)(item, set);
  assert.equal(result.demand, 4);
  assert.equal(result.premium, 15);
  assert.ok(Math.abs(result.rate - 65) < 1e-8);
  assert.equal(result.rateUsesReference, false);
  assert.equal(farmMarketMetrics(prices.slice(0, 1), fissures)(item, set).premium, null);
  const expired = [{ tier: "Lith", type: "Capture", expiry: "2020-01-01" }];
  const thin = { ...item, demand: { latest: 100, previousSix: 1 } };
  const fallback = farmMarketMetrics(prices, expired)(thin, set);
  assert.equal(fallback.demand, null);
  assert.equal(fallback.premium, 15);
  assert.ok(Math.abs(fallback.rate - 26) < 1e-8);
  assert.equal(fallback.rateUsesReference, true);
});
