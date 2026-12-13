import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const history = "https://relics.run/history/";
const output = process.argv[2] ? pathToFileURL(resolve(process.argv[2]))
  : new URL("../../deploy/assets/json/farm-market.json", import.meta.url);
const temp = new URL(`farm-market.${process.pid}.tmp`, output);
const today = Date.now();

async function get(path) {
  const response = await fetch(history + path, { signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

function day(daysAgo) {
  return new Date(today - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

async function loadDay(date) {
  return get(`price_history_${date}.json`);
}

function priceEstimate(entries) {
  // The archive has daily medians, so estimate the period median by weighting them by volume.
  const priced = entries.filter(({ median }) => Number.isFinite(median) && median > 0)
    .sort((a, b) => a.median - b.median);
  const midpoint = priced.reduce((sum, entry) => sum + entry.volume, 0) / 2;
  let cumulative = 0;
  for (const entry of priced) {
    cumulative += entry.volume;
    if (cumulative >= midpoint) return entry.median;
  }
  return null;
}

function rank(days, catalog) {
  const items = new Map();
  for (const data of days) {
    for (const rows of Object.values(data)) {
      for (const row of rows) {
        if (row.order_type !== "closed" || !Number.isFinite(row.volume) || row.volume <= 0) continue;
        const item = catalog.get(row.item_id);
        if (!item?.i18n.en?.name) continue;
        const key = JSON.stringify([item.slug, row.mod_rank ?? null, row.subtype ?? null]);
        if (!items.has(key)) items.set(key, { item, rows: [] });
        items.get(key).rows.push(row);
      }
    }
  }

  return Array.from(items.values(), ({ item, rows }) => ({
    slug: item.slug,
    name: item.i18n.en.name,
    rank: rows[0].mod_rank ?? null,
    subtype: rows[0].subtype ?? null,
    prime: item.tags?.includes("prime") || false,
    volume: rows.reduce((sum, entry) => sum + entry.volume, 0),
    price: priceEstimate(rows),
  })).sort((a, b) => b.volume - a.volume || a.name.localeCompare(b.name));
}

let lag = 1;
let latest = await loadDay(day(lag));
while (!latest && lag < 3) latest = await loadDay(day(++lag));
if (!latest) throw new Error("No recent Warframe Market history");
const dates = Array.from({ length: 7 }, (_, i) => day(lag + i));
const [catalog, ...earlier] = await Promise.all([
  get("item_data/items.json"),
  ...dates.slice(1).map(loadDay),
]);
const allDays = [latest, ...earlier];
if (!Array.isArray(catalog) || !allDays.every(data => data && Object.keys(data).length >= 100)) {
  throw new Error("Incomplete Warframe Market history");
}
const byId = new Map(catalog.map(item => [item.id, item]));
const periods = Object.fromEntries([["day", [latest]], ["week", allDays]].map(([key, days]) => {
  const rows = rank(days, byId);
  return [key, { all: rows.slice(0, 30), prime: rows.filter(row => row.prime) }];
}));
const previous = await readFile(output, "utf8").then(JSON.parse).catch(() => null);
if (!previous?.through || previous.through <= dates[0]) {
  await writeFile(temp, JSON.stringify({ through: dates[0], since: dates[6], periods }) + "\n");
  await rename(temp, output);
}
console.log(`Warframe Market history through ${dates[0]} (UTC)`);
