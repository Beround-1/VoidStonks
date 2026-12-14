import { fetchEndgameMarketHistory, fetchFarmMarketHistory } from "../../repositories/api.repository.js";
import { state } from "../../state.js";
import { getPlayerOdds, runsForDrop } from "../../utils/inventory/relic_drop_odds.utils.js";
import { missionMinutes, tiersOpenedBy } from "../../utils/inventory/relic_route.js";
import { getRequiredCount } from "../../utils/ui_utils.js";

let pending;
let endgamePending;

export function loadEndgameMarket() {
  endgamePending ??= fetchEndgameMarketHistory().catch(() => {
    endgamePending = undefined;
    return null;
  });
  return endgamePending;
}

export function loadFarmMarket() {
  pending ??= fetchFarmMarketHistory().catch(() => {
    pending = undefined;
    return null;
  });
  return pending;
}

export function farmMarketMetrics(primeRows, fissures) {
  const prices = new Map(primeRows.filter(row => row.price > 0).map(row => [row.name, row.price]));
  const { refinement, squadSize } = getPlayerOdds();
  const now = Date.now() - (globalThis._serverTimeOffset || 0);
  const minutesByTier = new Map();
  for (const fissure of fissures) {
    if (Date.parse(fissure.expiry) <= now) continue;
    const minutes = missionMinutes(fissure.type);
    for (const tier of tiersOpenedBy(fissure)) {
      minutesByTier.set(tier, Math.min(minutes, minutesByTier.get(tier) ?? Infinity));
    }
  }

  const partMinutes = new Map();
  const referenceMinutes = missionMinutes("Survival");
  function minutesForPart(part) {
    if (partMinutes.has(part)) return partMinutes.get(part);
    let live = Infinity;
    let reference = Infinity;
    for (const drop of state.itemsDatabase?.[part] || []) {
      const relic = drop.relic.replace(/ Relic$/i, "");
      const status = state.relicStatusDB?.[relic] ?? state.relicStatusDB?.[`${relic} Relic`];
      if (status !== "active" && status !== "aya") continue;
      const mission = minutesByTier.get(relic.split(" ")[0]);
      const runs = runsForDrop(drop, refinement, squadSize);
      if (!runs) continue;
      if (mission) live = Math.min(live, mission * runs);
      reference = Math.min(reference, referenceMinutes * runs);
    }
    const result = Number.isFinite(live) ? { minutes: live, reference: false } : { minutes: reference, reference: true };
    partMinutes.set(part, result);
    return result;
  }

  return (row, set) => {
    const series = row.demand;
    const demand = series?.previousSix >= 30 ? (series.latest * 6) / series.previousSix : null;
    const parts = set ? state.setsDatabase?.[set] ?? [] : row.prime && !/ Set$/i.test(row.name) ? [row.name] : [];
    const counts = parts.map(part => set ? Math.max(1, getRequiredCount(set, part) || 1) : 1);
    const timings = parts.map(minutesForPart);
    const minutes = timings.reduce((sum, timing, index) => sum + counts[index] * timing.minutes, 0);
    const rate = row.price > 0 && minutes > 0 && Number.isFinite(minutes) ? (row.price * 60) / minutes : null;
    const premium = set && row.price > 0 && parts.length && parts.every(part => prices.has(part))
      ? row.price - parts.reduce((sum, part, index) => sum + counts[index] * prices.get(part), 0) : null;
    return { demand, rate, premium, rateUsesReference: rate !== null && timings.some(timing => timing.reference) };
  };
}
