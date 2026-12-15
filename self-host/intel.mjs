import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const dir = process.env.INTEL_DIR || "/var/lib/guarded-intel";
const assets = process.env.INTEL_ASSETS || "/var/www/voidstonks/current/assets/json";
const day = 86400000;
const now = Date.now();
const date = (n) => new Date(now - n * day).toISOString().slice(0, 10);
const key = (row) => row.slug + ":" + (row.rank ?? "");
const agent = "GuardedSquad/1.0 (+https://warframe.anisolo.online/)";
await mkdir(dir, { recursive: true });
async function read(name, fallback) {
  try {
    return JSON.parse(await readFile(name, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}
async function save(name, value) {
  const target = dir + "/" + name + ".json";
  await writeFile(target + ".tmp", JSON.stringify(value));
  await rename(target + ".tmp", target);
}
async function get(url) {
  const response = await fetch(url, { headers: { "User-Agent": agent }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(new URL(url).hostname + " HTTP " + response.status);
  return response.json();
}
const market = await read(assets + "/endgame-market.json");
const items = market.rows.filter((r) => !r.subtype && r.week[1] > 0);
import { alerts } from "./alerts.mjs";
const old = await read(dir + "/feed.json", {});
const memory = await read(dir + "/memory.json", { days: {}, details: {}, scores: {}, books: {} });
const feed = { ...old };
async function update(name, operation) {
  try {
    feed[name] = { at: Date.now(), data: await operation() };
    console.log(name, "updated");
  } catch (error) {
    console.warn(name, error.message.slice(0, 100));
  }
}
async function history() {
  const dates = Array.from({ length: 33 }, (_, i) => date(i + 1));
  for (const d of dates) {
    if (memory.days[d]) continue;
    try {
      const raw = await get("https://relics.run/history/price_history_" + d + ".json");
      if (Object.keys(raw).length < 500) continue;
      const prices = {};
      for (const list of Object.values(raw))
        for (const r of list) {
          if (r.order_type === "closed" && !r.subtype && r.volume > 0 && r.median > 0)
            prices[r.item_id + ":" + (r.mod_rank ?? "")] = [r.median, r.volume];
        }
      memory.days[d] = prices;
    } catch (e) {
      console.warn("history", d, e.message);
    }
  }
  for (const d of Object.keys(memory.days)) if (!dates.includes(d)) delete memory.days[d];
  const ids = await get("https://relics.run/history/item_data/items.json");
  const id = new Map(ids.map((x) => [x.slug, x.id]));
  const latest = dates.find((d) => memory.days[d]);
  if (!latest) throw new Error("missing price history");
  const rows = [];
  for (const item of items) {
    const code = id.get(item.slug) + ":" + (item.rank ?? "");
    const series = dates.slice(dates.indexOf(latest)).map((d) => memory.days[d]?.[code] || null);
    if (!series.some(Boolean)) continue;
    rows.push({ slug: item.slug, rank: item.rank, name: item.name, ru: item.nameRu, category: item.category, series });
  }
  if (rows.length < 200) throw new Error("sparse market");
  return { latest, rows, coverage: dates.map((d) => !!memory.days[d]).slice(dates.indexOf(latest)) };
}
async function world() {
  const w = await get("https://api.warframestat.us/pc");
  if (!w.voidTrader || !w.fissures) throw new Error("world state missing");
  const v = w.vaultTrader;
  return {
    baro: w.voidTrader,
    rotations: [
      {
        label: "Арбитраж",
        title: w.arbitration?.expired || /^SolNode\d+$/i.test(w.arbitration?.node) ? null : w.arbitration?.node,
        expiry: w.arbitration?.expiry,
      },
      { label: "Вылазка", title: w.sortie?.boss, expiry: w.sortie?.expiry },
      { label: "Охота на Архонта", title: w.archonHunt?.boss, expiry: w.archonHunt?.expiry },
      ...(w.archimedeas || []).map((row) => ({
        label: "Архимедия",
        title: { "C T_ L A B": "Глубинная Архимедия", "C T_ H E X": "Временная Архимедия" }[row.type] || row.type,
        expiry: row.expiry,
      })),
      {
        label: "Ночная волна",
        title: w.nightwave?.activeChallenges?.length ? "Заданий: " + w.nightwave.activeChallenges.length : "",
        expiry: w.nightwave?.expiry,
      },
      {
        label: "Равнины Эйдолона",
        title: typeof w.cetusCycle?.isDay === "boolean" ? (w.cetusCycle.isDay ? "День" : "Ночь") : "",
        expiry: w.cetusCycle?.expiry,
      },
      ...(w.invasions || [])
        .filter((row) => !row.completed)
        .slice(0, 2)
        .map((row) => ({ label: "Вторжение", title: row.node })),
      ...(w.alerts || [])
        .filter((row) => row.mission?.node)
        .slice(0, 2)
        .map((row) => ({ label: "Тревога", title: row.mission.node, expiry: row.expiry })),
    ].filter((row) => row.title),
    prime: {
      expiry: v?.expiry,
      items: v?.inventory?.map((x) => x.item),
      next: v?.schedule?.filter((x) => Date.parse(x.expiry) > now).slice(0, 3),
    },
    circuit: w.duviriCycle?.choices?.find((x) => x.category === "hard")?.choices,
    steel: w.steelPath,
    news: w.news
      .filter((x) => x.link?.startsWith("https://") && Date.parse(x.date) > now - 90 * day)
      .slice(-15)
      .map((x) => ({ title: x.translations?.ru || x.message, url: x.link, date: x.date })),
    events: w.events?.map((x) => ({ name: x.description || x.tooltip, expiry: x.expiry })),
    fissures: w.fissures
      .filter((x) => Date.parse(x.expiry) > now)
      .map((x) => ({ node: x.node, tier: x.tier, type: x.missionType, expiry: x.expiry, steel: x.isHard })),
  };
}
async function books() {
  const slugs = [
    ...new Set(
      [...items.slice(0, 55), ...items.filter((r) => r.slug.endsWith("_set")).slice(0, 15)].map((r) => r.slug),
    ),
  ];
  const result = { ...old.books?.data };
  let count = 0;
  for (const slug of slugs) {
    await wait(550);
    try {
      const { data } = await get("https://api.warframe.market/v2/orders/item/" + slug);
      if (!Array.isArray(data)) continue;
      const groups = {};
      for (const order of data) {
        if (
          !order.visible ||
          !["online", "ingame"].includes(order.user?.status) ||
          order.subtype ||
          order.user.platform !== "pc" ||
          order.user.crossplay !== true ||
          order.perTrade !== 1 ||
          !["buy", "sell"].includes(order.type)
        )
          continue;
        const rank = order.rank ?? "";
        groups[rank] ??= { buy: [], sell: [] };
        groups[rank][order.type].push(order.platinum);
      }
      for (const id of Object.keys(result)) if (id.startsWith(slug + ":")) delete result[id];
      for (const [rank, g] of Object.entries(groups)) {
        const id = slug + ":" + rank;
        const previous = memory.books[id] || [];
        const sellers = g.sell.length;
        const baseline = previous.find((x) => now - x[0] >= 3600000);
        result[id] = {
          at: Date.now(),
          sellers,
          buyers: g.buy.length,
          bid: Math.max(...g.buy),
          ask: Math.min(...g.sell),
          prior: baseline?.[1],
        };
        memory.books[id] = [[now, sellers], ...previous.filter((x) => now - x[0] < 7200000)];
      }
      count++;
    } catch (error) {
      console.warn(slug, error.message);
      if (/429|403/.test(error.message)) break;
    }
  }
  if (!count) throw new Error("no books");
  return result;
}
async function relicDrops() {
  const catalog = await get("https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Relics.json");
  const bySlug = Object.create(null);
  for (const relic of catalog) {
    if (!relic.name.endsWith(" Intact") || !relic.drops?.length) continue;
    const name = relic.name.replace(/ Intact$/, "");
    const drops = relic.drops
      .filter((row) => row.location && row.chance > 0)
      .sort((a, b) => b.chance - a.chance)
      .slice(0, 3)
      .map((row) => ({ location: row.location, chance: row.chance }));
    if (!drops.length) continue;
    for (const reward of relic.rewards || []) {
      const slug = reward.item?.warframeMarket?.urlName;
      if (slug && reward.chance > 0)
        (bySlug[slug] ??= []).push({ name, drops, vaulted: Boolean(relic.vaulted), rewardChance: reward.chance });
    }
  }
  if (Object.keys(bySlug).length < 20) throw Error("Incomplete relic catalog");
  return bySlug;
}
async function weapons() {
  const guns = await get("https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Primary.json");
  return guns
    .filter(
      (g) =>
        g.type === "Rifle" &&
        g.totalDamage > 0 &&
        g.fireRate > 0 &&
        g.magazineSize > 0 &&
        g.reloadTime > 0 &&
        g.criticalMultiplier &&
        g.multishot === 1,
    )
    .map((g) => ({
      name: g.name,
      base: g.totalDamage,
      crit: g.criticalChance,
      multi: g.criticalMultiplier,
      rate: g.fireRate,
      reload: g.reloadTime,
      mag: g.magazineSize,
      physical: g.damagePerShot?.slice(0, 3),
    }));
}
async function videos() {
  const token = process.env.YOUTUBE_API_KEY;
  const suffix = "&key=" + encodeURIComponent(token);
  const search = await get(
    "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=25&q=warframe%20build%20steel%20path&publishedAfter=" +
      date(14) +
      "T00:00:00Z" +
      suffix,
  );
  const ids = search.items.map((v) => v.id.videoId);
  const result = await get(
    "https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=" + ids.join(",") + suffix,
  );
  return result.items.map((v) => ({
    id: v.id,
    title: v.snippet.title,
    views: Number(v.statistics.viewCount),
    channel: v.snippet.channelTitle,
    date: v.snippet.publishedAt,
  }));
}
const due = (name, hours) => now - (old[name]?.at || 0) > hours * 3600000;
await update("world", world);
await save("feed", feed);
if (due("history", 4)) await update("history", history);
await save("memory", memory);
await save("feed", feed);
if (due("drops", 24) || !old.drops?.version) {
  const previous = feed.drops;
  await update("drops", relicDrops);
  if (feed.drops !== previous) feed.drops.version = 1;
}
if (due("weapons", 24)) await update("weapons", weapons);
if (process.env.BUILD_SNAPSHOT) {
  const snapshot = await read(process.env.BUILD_SNAPSHOT, null);
  if (Array.isArray(snapshot?.data) && snapshot.at) feed.builds = snapshot;
}
if (process.env.YOUTUBE_API_KEY && due("videos", 2)) await update("videos", videos);
await save("memory", memory);
await save("feed", feed);
await update("books", books);
try {
  await alerts(feed, memory);
} catch {
  console.warn("Invalid alert configuration");
}
await save("memory", memory);
await save("feed", feed);
