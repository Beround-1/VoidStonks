import { state } from "../../state.js";
import { getRequiredCount } from "../../utils/ui_utils.js";
import { getRelicCounts } from "../../utils/inventory/relic_counts.js";
import { getPlayerOdds, relicOpenEV } from "../../utils/inventory/relic_drop_odds.utils.js";
import { bestFissure, missionMinutes, tiersOpenedBy } from "../../utils/inventory/relic_route.js";
import { resumenMisiones } from "../../utils/inventory/rendimiento_mision.js";
import { initSesionesFarmeo, leeSesiones, minutosDeReliquia } from "./sesiones_farmeo.service.js";
import { serverNow } from "../server_clock.service.js";
import { fetchBriefingWeeklies } from "../../repositories/api.repository.js";

const weeklyCache = new Map();

export function briefingWeeklies(language) {
  const previous = weeklyCache.get(language);
  if (previous && previous.until > Date.now()) return previous.promise;
  const promise = fetchBriefingWeeklies(language).then(({ archimedeas, circuit }) => {
    const now = serverNow();
    return {
      archimedeas: (Array.isArray(archimedeas) ? archimedeas : []).filter(event => Date.parse(event.expiry) > now),
      incarnons: Date.parse(circuit?.expiry) > now && Array.isArray(circuit.choices)
        ? (circuit.choices.find(group => group.categoryKey === "EXC_HARD")?.choices ?? []) : [],
    };
  });
  weeklyCache.set(language, { promise, until: Date.now() + 120_000 });
  return promise;
}

export function briefingSetCandidates(sets, inventory, prices, required) {
  const candidates = [];
  for (const [name, parts] of Object.entries(sets)) {
    const full = prices.get(`${name} Set`);
    if (!full || !parts.length || parts.some(part => !prices.get(part))) continue;
    let held = 0;
    let missingCost = 0;
    const missing = [];
    for (const part of parts) {
      const count = Math.max(1, required(name, part) || 1);
      const owned = Math.min(count, Math.max(0, inventory[part] || 0));
      const price = prices.get(part).week[1];
      held += owned * price;
      missingCost += (count - owned) * price;
      if (owned < count) missing.push({ row: prices.get(part), count: count - owned });
    }
    if (!held || missing.length > 1) continue;
    candidates.push({ name, full, held, missing, missingCost, advantage: full.week[1] - missingCost - held });
  }
  return candidates.sort((a, b) => b.advantage - a.advantage || b.held - a.held);
}

export function briefingPlan(history, fissures, { minutes, setup }) {
  const rows = history?.rows ?? [];
  const prices = new Map(rows.filter(row => row.rank == null && row.week[1] > 0).map(row => [row.name, row]));
  const counts = getRelicCounts();
  const odds = getPlayerOdds();
  const now = serverNow();
  const active = fissures.filter(mission => Date.parse(mission.expiry) > now);
  const available = Object.entries(state.relicStatusDB ?? {}).filter(([, status]) => status === "active").map(([relic]) => relic);
  const names = [...new Set([...Object.keys(counts), ...available].map(relic => relic.replace(/ Relic$/i, "")))];
  const missionByTier = new Map(["Lith", "Meso", "Neo", "Axi", "Requiem"].map(tier => [
    tier, bestFissure(active.filter(fissure => tiersOpenedBy(fissure).includes(tier))),
  ]));
  const routes = [];
  for (const relic of names) {
    const drops = state.relicsDatabase?.[relic] || state.relicsDatabase?.[`${relic} Relic`];
    if (!drops?.length) continue;
    const ranked = drops.map(drop => prices.get(drop.name)).filter(Boolean).sort((a, b) => b.week[1] - a.week[1]);
    if (!ranked.length) continue;
    const owned = counts[relic] || 0;
    const mission = missionByTier.get(relic.split(" ")[0]);
    const measured = minutosDeReliquia(relic);
    const run = measured || missionMinutes(mission?.type || "Survival");
    const availableMinutes = mission ? Math.min(minutes, (Date.parse(mission.expiry) - now) / 60_000) : minutes;
    const rounds = Math.min(owned || 1, Math.floor((availableMinutes - setup) / run));
    if (rounds < 1) continue;
    const ev = relicOpenEV(drops, { ...odds, valueOf: drop => prices.get(drop.name)?.week[1] ?? 0 });
    routes.push({ relic, owned, mission, run, rounds, total: ev * rounds, top: ranked[0] });
  }
  routes.sort((a, b) => Number(!!b.owned) - Number(!!a.owned) || b.total - a.total);

  const sets = briefingSetCandidates(state.setsDatabase ?? {}, state.primeInventory ?? {}, prices, getRequiredCount);
  const moves = rows.filter(row => row.day[0] >= 30 && row.week[0] - row.day[0] >= 30)
    .map(row => ({ row, ratio: row.day[0] * 6 / (row.week[0] - row.day[0]) }))
    .filter(entry => entry.ratio > 1).sort((a, b) => b.ratio - a.ratio).slice(0, 3);
  return { route: routes[0], sets: sets.slice(0, 3), moves, odds };
}

export async function briefingPastRuns() {
  await initSesionesFarmeo();
  return resumenMisiones(leeSesiones()).slice(0, 3);
}

import { fetchIntel } from "../../repositories/api.repository.js";
export async function intelSummary() {
  const {history} = await fetchIntel();
  const top = history.data.rows.reduce((best,r) => (r.series[0]?.[1]||0) > (best?.series[0]?.[1]||0) ? r : best,null);
  return top ? (top.ru || top.name) + " · " + top.series[0][1] + " шт. за " + history.data.latest : "";
}
