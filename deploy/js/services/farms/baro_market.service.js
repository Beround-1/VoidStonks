import { fetchBaroMarketHistory } from "../../repositories/api.repository.js";
import { dbHelper } from "../../repositories/storage.repository.js";

const WATCH_KEY = "guarded-squad-baro-watch";
let marketPromise;
let fetchedAt = 0;
let watchPromise;

export function loadBaroMarket() {
  if (!marketPromise || Date.now() - fetchedAt > 300000) {
    fetchedAt = Date.now();
    marketPromise = fetchBaroMarketHistory().then(buildBaroMarket).catch(error => {
      marketPromise = null;
      throw error;
    });
  }
  return marketPromise;
}

export function loadBaroWatch() {
  watchPromise ??= dbHelper.get(WATCH_KEY).then(saved => new Set(Array.isArray(saved) ? saved : []));
  return watchPromise;
}

export function saveBaroWatch(watch) {
  return dbHelper.set(WATCH_KEY, [...watch]);
}

const DAY_MS = 86_400_000;
const shift = (date, days) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
const keyOf = (id, rank) => JSON.stringify([id, rank]);

function windowStats(series, start, end) {
  const samples = series.filter(row => row.date >= start && row.date <= end);
  const volume = samples.reduce((sum, row) => sum + row.volume, 0);
  if (samples.length < 2 || volume < 5) return null;
  let seen = 0;
  const midpoint = [...samples].sort((a, b) => a.price - b.price).find(row => {
    seen += row.volume;
    return seen >= volume / 2;
  });
  return { price: midpoint.price, volume };
}

function edition(date, series, asOf) {
  if (shift(date, 3) > asOf) return null;
  const before = windowStats(series, shift(date, -3), shift(date, -1));
  const after = windowStats(series, shift(date, 1), shift(date, 3));
  if (!before || !after) return null;
  const recovery = shift(date, 10) <= asOf
    ? windowStats(series, shift(date, 7), shift(date, 10)) : null;
  return { date, before, after, recovery, change: (after.price / before.price - 1) * 100 };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
}

function repeatedDrop(editions) {
  return editions.length >= 2 && editions.filter(visit => visit.change <= -10).length / editions.length >= .75;
}

export function buildBaroMarket(snapshot) {
  const byVariant = new Map();
  for (const [date, records] of Object.entries(snapshot.days).sort(([a], [b]) => a.localeCompare(b))) {
    for (const [id, rank, price, volume] of records) {
      const key = keyOf(id, rank);
      if (!byVariant.has(key)) byVariant.set(key, []);
      byVariant.get(key).push({ date, price, volume });
    }
  }
  const backtest = { signals: 0, hits: 0 };
  const rows = snapshot.inventory.flatMap(item => {
    const available = [...byVariant.keys()].map(value => JSON.parse(value)).filter(([id]) => id === item.id)
      .map(([, rank]) => rank);
    const highest = Math.max(...available.filter(Number.isInteger));
    const ranks = available.filter(rank => rank === null || rank === 0 || rank === highest);
    if (!ranks.length) ranks.push(null);
    return ranks.map(rank => {
      const series = byVariant.get(keyOf(item.id, rank)) || [];
      const now = windowStats(series, shift(snapshot.asOf, -2), snapshot.asOf);
      const prior = windowStats(series, shift(snapshot.asOf, -5), shift(snapshot.asOf, -3));
      const editions = item.visits.map(visit => edition(visit, series, snapshot.asOf)).filter(Boolean);
      if (rank === 0 || rank === null) {
        editions.forEach((visit, index) => {
          const earlier = editions.slice(0, index).filter(previous => shift(previous.date, 3) < visit.date);
          if (!repeatedDrop(earlier)) return;
          backtest.signals++;
          if (visit.change <= -10) backtest.hits++;
        });
      }
      const dropVisits = editions.filter(visit => visit.change <= -10);
      const measurableRecoveries = dropVisits.filter(visit => visit.recovery);
      return {
        ...item, rank, series, now, editions, drops: dropVisits.length,
        last: item.visits.at(-1),
        change: now && prior ? (now.price / prior.price - 1) * 100 : null,
        typical: editions.length ? median(editions.map(visit => visit.change)) : null,
        repeatedDrop: repeatedDrop(editions),
        recovery: measurableRecoveries.filter(({ recovery, before }) => recovery.price >= before.price).length,
        recoverySamples: measurableRecoveries.length,
      };
    });
  });
  const visits = [...new Set(snapshot.inventory.flatMap(item => item.visits))].sort().reverse();
  return { rows, visits, asOf: snapshot.asOf, backtest };
}
