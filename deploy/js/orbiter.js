import { hubInstant } from "./utils/hub_time.js";
import { escapeHTML } from "./utils/escape_html.js";

const hero = document.querySelector(".orbiter-hero");
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
let frame;
window.addEventListener(
  "scroll",
  () => {
    if (!motion.matches || frame) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      hero.style.setProperty("--pan-y", Math.min(32, window.scrollY * 0.095) + "px");
    });
  },
  { passive: true },
);
hero.addEventListener("pointermove", (event) => {
  if (!motion.matches || event.pointerType !== "mouse") return;
  const offset = event.clientX / hero.clientWidth - 0.5;
  hero.style.setProperty("--pan-x", offset * 28 + "px");
});
hero.addEventListener("pointerleave", () => hero.style.removeProperty("--pan-x"));

const count = new Intl.NumberFormat("ru");
const time = new Intl.DateTimeFormat("ru", { dateStyle: "short", timeStyle: "short" });
const esc = (value) => escapeHTML(String(value ?? ""));
const tile = (label, title, detail, url, expiry, prefix = "") =>
  '<a class="tile" href="' +
  esc(url) +
  '"><small>' +
  esc(label) +
  "</small><strong>" +
  esc(title) +
  '</strong><small data-expiry="' +
  esc(expiry) +
  '" data-prefix="' +
  esc(prefix) +
  '">' +
  esc(detail) +
  "</small></a>";
function ends(expiry) {
  const deadline = hubInstant(expiry);
  if (deadline === null) return "";
  const minutes = Math.ceil((deadline - Date.now()) / 60000);
  if (minutes <= 0) return "Завершилось";
  if (minutes <= 60) {
    const seconds = Math.ceil((deadline - Date.now()) / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
  if (minutes < 1440) return "Через " + Math.ceil(minutes / 60) + " ч.";
  return "До " + time.format(deadline);
}
let snapshot;
const modes = new Set(["all", "fissures", "steel", "weekly"]);
const filters = document.querySelector("#event-filters");
filters.addEventListener("click", ({ target }) => {
  const button = target.closest("button");
  if (!modes.has(button?.value)) return;
  for (const tab of filters.querySelectorAll("button")) tab.setAttribute("aria-pressed", String(tab === button));
  if (snapshot) renderEvents(snapshot);
});

function renderEvents(world) {
  const mode = filters.querySelector('[aria-pressed="true"]').value;
  const all = mode === "all";
  const active = (world.rotations || []).filter(
    (row) => row.title && (!row.expiry || hubInstant(row.expiry) > Date.now()),
  );
  const fissures = (world.fissures || [])
    .filter((row) => hubInstant(row.expiry) > Date.now() && (mode !== "steel" || row.steel))
    .sort((a, b) => hubInstant(a.expiry) - hubInstant(b.expiry));
  const baro = world.baro;
  const arriving = hubInstant(baro?.activation) > Date.now();
  const tiles =
    mode === "weekly"
      ? []
      : fissures
          .slice(0, all ? 3 : 24)
          .map((row) =>
            tile(
              "Разрыв · " + row.tier + (row.steel ? " · СП" : ""),
              row.node,
              [row.type, ends(row.expiry)].join(" · "),
              "intel.html#calendar",
              row.expiry,
              row.type + " · ",
            ),
          );
  if (all || mode === "weekly") {
    const rotations = all
      ? active
      : active.filter((row) => ["Охота на Архонта", "Архимедия", "Ночная волна"].includes(row.label));
    tiles.push(
      ...rotations.map((row) => tile(row.label, row.title, ends(row.expiry), "/#bounties/endgame", row.expiry)),
    );
    if (baro?.location)
      tiles.unshift(
        tile(
          arriving ? "Следующий визит Баро" : "Баро Ки’Тиир",
          baro.location,
          ends(arriving ? baro.activation : baro.expiry),
          "/#bounties/traders",
          arriving ? baro.activation : baro.expiry,
        ),
      );
  }
  const grid = document.querySelector("#operations-grid");
  if (!grid.contains(document.activeElement))
    grid.innerHTML = tiles.join("") || "<p>Активных событий в этой подборке нет.</p>";
}

const farmSearch = document.querySelector("#farm-search");
const farmList = document.querySelector("#farm-list");
const farmStatus = document.querySelector("#farm-status");
let farmFeed;
const normalized = (filter) =>
  String(filter ?? "")
    .toLowerCase()
    .replaceAll("ё", "е");
function renderFarm() {
  if (!farmFeed) return;
  const history = farmFeed.history?.data;
  const dropMap = farmFeed.drops?.data;
  if (!history || !dropMap) {
    farmStatus.textContent = "Данные о добыче или продажах пока недоступны.";
    return;
  }
  const term = normalized(farmSearch.value.trim());
  const matches = history.rows.filter(
    (row) => dropMap[row.slug] && row.series[0] && normalized(row.name + " " + (row.ru || "")).includes(term),
  );
  const sorted = matches.sort((a, b) => b.series[0][1] - a.series[0][1]).slice(0, 12);
  farmStatus.textContent = sorted.length
    ? "Сделки · " + history.latest + " UTC • Дроп WFCD · " + time.format(farmFeed.drops.at)
    : "Не нашли предмет среди торгуемых наград реликвий.";
  farmList.innerHTML = sorted
    .map((row) => {
      const [price, volume] = row.series[0];
      const sources = dropMap[row.slug]
        .slice()
        .sort((a, b) => Number(a.vaulted) - Number(b.vaulted))
        .map((relic) => {
          const paths = relic.drops
            .map((drop) => "<li>" + esc(drop.location) + " · " + count.format(drop.chance) + "%</li>")
            .join("");
          return (
            '<li><a href="/#relic/' +
            encodeURIComponent(relic.name) +
            '">' +
            esc(relic.name) +
            "</a> · " +
            count.format(relic.rewardChance) +
            "% из нетронутой" +
            (relic.vaulted ? " · архивная по WFCD. Доступность источников может отличаться." : "") +
            "<ul>" +
            paths +
            "</ul></li>"
          );
        })
        .join("");
      return (
        '<article class="tile gs-drop"><h3>' +
        esc(row.ru || row.name) +
        "</h3><p>" +
        count.format(price) +
        " пл. · " +
        count.format(volume) +
        " продаж</p><details><summary>Реликвии и миссии</summary><ul>" +
        sources +
        '</ul></details><a href="intel.html#market?q=' +
        encodeURIComponent(row.name) +
        '">На биржу →</a></article>'
      );
    })
    .join("");
}
farmSearch.addEventListener("input", renderFarm);
try {
  const saved = JSON.parse(localStorage.getItem("voidStonks_save")) || {};
  const sum = (entries) =>
    Object.values(entries || {}).reduce(
      (total, value) => total + (typeof value === "number" && value > 0 ? value : 0),
      0,
    );
  const relics = sum(Array.isArray(saved.inventory) ? saved.inventory.map((item) => item?.count) : saved.inventory);
  const parts = sum(saved.primeInventory);
  document.querySelector("#arsenal-status").textContent =
    relics || parts
      ? count.format(relics) + " реликвий · " + count.format(parts) + " прайм-деталей"
      : "Инвентарь в этом браузере пока пуст";
} catch {
  document.querySelector("#arsenal-status").textContent = "Инвентарь недоступен";
}

async function update() {
  const status = document.querySelector("#data-status");
  try {
    const response = await fetch("/intel-feed.json", { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error(String(response.status));
    const feed = await response.json();
    farmFeed = feed;
    if (!farmList.contains(document.activeElement) && !farmList.querySelector("details[open]")) renderFarm();
    snapshot = feed.world?.data || {};
    renderEvents(snapshot);
    status.textContent = feed.world?.at
      ? "Игровые данные · " + time.format(feed.world.at)
      : "Игровые данные недоступны";
    const history = feed.history?.data;
    if (history) {
      document.querySelector("#market-status").textContent = "Закрытые сделки · " + history.latest + " UTC";
      document.querySelector("#market-grid").innerHTML = history.rows
        .filter((row) => row.series[0])
        .sort((a, b) => b.series[0][1] - a.series[0][1])
        .slice(0, 4)
        .map((row) =>
          tile(
            "Сделки · " + history.latest,
            row.ru || row.name,
            count.format(row.series[0][0]) + " пл. · " + count.format(row.series[0][1]) + " продаж",
            "https://warframe.market/ru/items/" + encodeURIComponent(row.slug),
          ),
        )
        .join("");
    }
  } catch {
    status.textContent = "Обновление недоступно. Повторим через 5 минут.";
  }
}
update();
setInterval(update, 300000);

setInterval(() => {
  if (document.hidden) return;
  for (const timer of document.querySelectorAll("#operations-grid [data-expiry]")) {
    if (timer.dataset.expiry) timer.textContent = timer.dataset.prefix + ends(timer.dataset.expiry);
  }
}, 1000);
