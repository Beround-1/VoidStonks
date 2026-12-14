import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const output = resolve(process.argv[2] || "deploy/assets/json/baro-market.json");
const archive = "https://relics.run/history/";
const wiki = "https://wiki.warframe.com/w/Module:Baro/data?action=raw";
const dayMs = 86_400_000;
const date = (base, offset = 0) => new Date(Date.parse(base) + dayMs * offset).toISOString().slice(0, 10);
const today = new Date().toISOString().slice(0, 10);
const lookback = 182;
const oldest = date(today, -lookback);
const yesterday = date(today, -1);
const previous = await readFile(output, "utf8").then(JSON.parse).catch(() => null);

async function fetchData(url, json = true) {
  const response = await fetch(url, {
    headers: { "User-Agent": "GuardedSquad/1.0 (+https://warframe.anisolo.online/)" },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return json ? response.json() : response.text();
}

const [source, catalog] = await Promise.all([fetchData(wiki, false), fetchData(archive + "item_data/items.json")]);
const byName = new Map(catalog.map(item => [item.i18n.en?.name.toLowerCase(), item]));
const inventory = [];
for (const entry of source.matchAll(/^\t\t\["((?:[^"\\]|\\.)+)"\] = \{\r?\n([\s\S]*?)^\t\t\},?\r?$/gm)) {
  const [, label, fields] = entry;
  const item = byName.get(label.toLowerCase());
  const dates = fields.match(/^\t\t\tOfferingDates = \{([\s\S]*?)\}/m)?.[1];
  const ducats = Number(fields.match(/^\t\t\tDucatCost = (\d+),/m)?.[1]);
  if (!item || !dates || !(ducats > 0)) continue;
  const visits = [...new Set([...dates.matchAll(/"(\d{4}-\d{2}-\d{2})"/g)].map(match => match[1]))]
    .filter(day => day <= today).sort();
  if (visits.length) inventory.push({
    id: item.id, slug: item.slug, name: item.i18n.en.name, ru: item.i18n.ru?.name,
    ducats, visits, credits: Number(fields.match(/^\t\t\tCreditCost = (\d+),/m)?.[1] || 0),
  });
}
if (inventory.length < 30) throw new Error("Invalid Baro archive");
const known = new Set(inventory.map(item => item.id));
const dates = Array.from({ length: lookback }, (_, i) => date(oldest, i));
const dayData = {};
const queue = [];
for (const day of dates) {
  if (previous?.version === 1 && previous.days[day] && day < date(today, -3)) {
    dayData[day] = previous.days[day];
  } else {
    queue.push(day);
  }
}
const catalogChanged = inventory.some(item => !previous?.inventory?.some(old => old.id === item.id));
if (catalogChanged && previous?.version === 1) {
  queue.splice(0, queue.length, ...dates);
}
async function worker() {
  while (queue.length) {
    const day = queue.pop();
    try {
      const raw = await fetchData(archive + `price_history_${day}.json`);
      if (Object.keys(raw).length < 100) throw new Error("Incomplete history");
      const rows = Object.values(raw).flat().filter(row =>
        known.has(row.item_id) && row.order_type === "closed" && row.subtype == null &&
        Number.isFinite(row.median) && row.median > 0 &&
        Number.isFinite(row.volume) && row.volume > 0);
      dayData[day] = rows.map(row => [row.item_id, row.mod_rank ?? null, row.median, row.volume]);
    } catch (error) {
      console.warn(`Baro market ${day}: ${error.message}`);
      if (previous?.version === 1 && previous.days[day]) dayData[day] = previous.days[day];
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
const ordered = Object.fromEntries(Object.entries(dayData).sort(([a], [b]) => a.localeCompare(b)));
const asOf = Object.keys(ordered).at(-1);
if (!asOf || asOf < date(yesterday, -2) || Object.keys(ordered).length < 14) throw new Error("Insufficient Baro market coverage");
const temp = `${output}.${process.pid}.tmp`;
await writeFile(temp, JSON.stringify({ version: 1, asOf, inventory, days: ordered }) + "\n");
await rename(temp, output);
console.log(`Baro: ${inventory.length} matched items, ${Object.keys(ordered).length} market days through ${asOf}`);
