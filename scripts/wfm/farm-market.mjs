import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const history = "https://relics.run/history/";
const output = process.argv[2] ? pathToFileURL(resolve(process.argv[2]))
  : new URL("../../deploy/assets/json/farm-market.json", import.meta.url);
const temp = new URL(`farm-market.${process.pid}.tmp`, output);
const endgameOutput = new URL("endgame-market.json", output);
const endgameTemp = new URL(`endgame-market.${process.pid}.tmp`, output);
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

function rank(days, catalog, namesRu) {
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
    nameRu: namesRu[item.slug],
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
const previous = await readFile(output, "utf8").then(JSON.parse).catch(() => null);
const locale = fetch("https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/i18n/ru.json", {
  signal: AbortSignal.timeout(15_000),
}).then(response => response.ok ? response.json() : {}).catch(() => ({}));
const [catalog, translations, ...earlier] = await Promise.all([
  get("item_data/items.json"),
  locale,
  ...dates.slice(1).map(loadDay),
]);
const allDays = [latest, ...earlier];
if (!Array.isArray(catalog) || !allDays.every(data => data && Object.keys(data).length >= 100)) {
  throw new Error("Incomplete Warframe Market history");
}
const byId = new Map(catalog.map(item => [item.id, item]));
const tagsBySlug = new Map(catalog.map(item => [item.slug, item.tags ?? []]));
const namesRu = Object.create(null);
for (const saved of Object.values(previous?.periods || {})) {
  for (const item of [...saved.all, ...saved.prime]) {
    if (item.nameRu) namesRu[item.slug] = item.nameRu;
  }
}
for (const item of catalog) {
  const name = item.i18n.ru?.name || translations[item.gameRef]?.name;
  if (name) namesRu[item.slug] = name;
}
const primeParts = {
  Blueprint: "Чертёж",
  "Neuroptics Blueprint": "Чертёж нейрооптики",
  "Systems Blueprint": "Чертёж системы",
  "Chassis Blueprint": "Чертёж каркаса",
  Barrel: "Ствол",
  Receiver: "Ствольная коробка",
  Stock: "Приклад",
  Blade: "Клинок",
  Handle: "Рукоять",
};
const namesByEnglish = new Map(catalog.filter(item => item.tags?.includes("set"))
  .map(item => [item.i18n.en?.name, namesRu[item.slug]]));
for (const item of catalog) {
  if (!item.tags?.includes("prime") || namesRu[item.slug]) continue;
  const match = item.i18n.en?.name.match(/^(.+? Prime) (.+)$/);
  const base = match && namesByEnglish.get(`${match[1]} Set`);
  if (base && primeParts[match[2]]) namesRu[item.slug] = `${base} · ${primeParts[match[2]]}`;
}
const variantKey = ({ slug, rank, subtype }) => JSON.stringify([slug, rank, subtype]);
const daily = rank([latest], byId, namesRu);
const weekly = rank(allDays, byId, namesRu);
const dailyByKey = new Map(daily.map(row => [variantKey(row), row]));
const todayVolume = new Map(daily.map(row => [variantKey(row), row.volume]));
const demand = new Map(weekly.map(row => {
  const key = variantKey(row);
  const latest = todayVolume.get(key) ?? 0;
  return [key, { latest, previousSix: row.volume - latest }];
}));

const periods = Object.fromEntries([["day", daily], ["week", weekly]].map(([key, rows]) => {
  for (const row of rows) row.demand = demand.get(variantKey(row));
  const trending = rows.filter(row => row.demand.previousSix >= 30)
    .sort((a, b) => b.demand.latest / b.demand.previousSix - a.demand.latest / a.demand.previousSix)
    .slice(0, 60);
  const selected = new Set([...rows.slice(0, 120), ...trending]);
  return [key, { all: rows.filter(row => selected.has(row)), prime: rows.filter(row => row.prime) }];
}));
if (!previous?.through || previous.through <= dates[0]) {
  await writeFile(temp, JSON.stringify({ through: dates[0], since: dates[6], periods }) + "\n");
  await rename(temp, output);
}
const previousEndgame = await readFile(endgameOutput, "utf8").then(JSON.parse).catch(() => null);
if (!previousEndgame?.through || previousEndgame.through <= dates[0]) {
  const rows = weekly.map(row => {
    const tags = tagsBySlug.get(row.slug);
    const category = tags.includes("mod") ? "mod" : tags.includes("arcane_enhancement") ? "arcane"
      : tags.includes("weapon") && !tags.includes("component") && !tags.includes("blueprint") ? "weapon" : "other";
    const dayRow = dailyByKey.get(variantKey(row));
    return {
      slug: row.slug, name: row.name, nameRu: row.nameRu, rank: row.rank, subtype: row.subtype, category,
      day: dayRow ? [dayRow.volume, dayRow.price] : [0, null], week: [row.volume, row.price],
    };
  });
  await writeFile(endgameTemp, JSON.stringify({ through: dates[0], since: dates[6], rows }) + "\n");
  await rename(endgameTemp, endgameOutput);
}
console.log(`Warframe Market history through ${dates[0]} (UTC)`);
