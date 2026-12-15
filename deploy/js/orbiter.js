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
      ...rotations.map((row) => tile(row.label, row.title, ends(row.expiry), "intel.html#calendar", row.expiry)),
    );
    if (baro?.location)
      tiles.unshift(
        tile(
          arriving ? "Следующий визит Баро" : "Баро Ки’Тиир",
          baro.location,
          ends(arriving ? baro.activation : baro.expiry),
          "intel.html#calendar",
          arriving ? baro.activation : baro.expiry,
        ),
      );
  }
  const grid = document.querySelector("#operations-grid");
  if (!grid.contains(document.activeElement))
    grid.innerHTML = tiles.join("") || "<p>Активных событий в этой подборке нет.</p>";
}

const missionReadout = document.querySelector("#node-readout");
const fieldGoals = document.querySelector("#field-objectives");
fieldGoals.innerHTML =
  '<a href="#operations"><strong>Закрыть разрывы Бездны</strong><small id="field-fissures"></small></a>' +
  '<a href="#farm"><strong>Найти предмет для фарма</strong><small>Реликвии, миссии и шансы</small></a>' +
  '<a href="intel.html#market"><strong>Проверить цены перед продажей</strong><small>Цена и объём сделок</small></a>';
function renderDispatch(world) {
  const live = (world.fissures || []).filter((row) => hubInstant(row.expiry) > Date.now());
  const mission = live.find((row) => row.steel) || live[0];
  document.querySelector("#field-fissures").textContent = count.format(live.length) + " активных разрывов";
  document.querySelector("#field-next").textContent = mission
    ? mission.node + " · " + mission.type + " · " + mission.tier
    : "Данные об открытых разрывах сейчас недоступны.";
  if (mission)
    missionReadout.innerHTML =
      "<small>Активный разрыв · " +
      esc(mission.tier) +
      "</small><strong>" +
      esc(mission.node) +
      "</strong><span>" +
      esc(mission.type) +
      '</span><a class="action" href="intel.html#calendar">Открыть →</a>';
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
const inventoryList = document.querySelector("#inventory-list");
function readSave() {
  try {
    return JSON.parse(localStorage.getItem("voidStonks_save")) || {};
  } catch {
    return {};
  }
}
function renderInventory() {
  const saved = readSave();
  const groups = [
    ["relic", "Реликвии", Array.isArray(saved.inventory) ? saved.inventory.map((row) => [row.name, row.count]) : []],
    ["part", "Прайм-детали", Object.entries(saved.primeInventory || {})],
  ];
  inventoryList.innerHTML = groups
    .map(
      ([kind, title, entries]) =>
        "<article><h3>" +
        esc(title) +
        '</h3><form data-inventory="' +
        kind +
        '"><label>Название <input name="item" required></label> <label>Количество <input type="number" name="amount" min="0" step="1" required></label> <button>Сохранить</button></form>' +
        entries
          .filter(([name, amount]) => name && amount > 0)
          .map(
            ([name, amount]) =>
              "<div>" +
              (kind === "relic"
                ? '<a href="#relic/' + encodeURIComponent(name) + '">' + esc(name) + "</a>"
                : esc(name)) +
              " · " +
              count.format(amount) +
              "</div>",
          )
          .join("") +
        "</article>",
    )
    .join("");
}
inventoryList.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = new FormData(event.target);
  const name = String(values.get("item")).trim();
  const amount = Number(values.get("amount"));
  if (!name || !Number.isSafeInteger(amount) || amount < 0) return;
  const saved = readSave();
  if (event.target.dataset.inventory === "relic") {
    saved.inventory = (Array.isArray(saved.inventory) ? saved.inventory : []).filter((row) => row.name !== name);
    if (amount) saved.inventory.push({ name, count: amount });
  } else {
    saved.primeInventory = Object.fromEntries(
      Object.entries(saved.primeInventory || {}).filter(([key]) => key !== name),
    );
    if (amount)
      Object.defineProperty(saved.primeInventory, name, { value: amount, enumerable: true, configurable: true });
  }
  try {
    localStorage.setItem("voidStonks_save", JSON.stringify(saved));
    renderInventory();
    updateArsenalStatus();
  } catch {
    document.querySelector("#arsenal-status").textContent = "Не удалось сохранить инвентарь";
  }
});
function updateArsenalStatus() {
  const saved = readSave();
  const relics = Array.isArray(saved.inventory)
    ? saved.inventory.reduce((sum, row) => sum + (Number(row.count) || 0), 0)
    : 0;
  const parts = Object.values(saved.primeInventory || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
  document.querySelector("#arsenal-status").textContent =
    relics || parts
      ? count.format(relics) + " реликвий · " + count.format(parts) + " прайм-деталей"
      : "Инвентарь в этом браузере пока пуст";
}
updateArsenalStatus();
renderInventory();

async function update() {
  const status = document.querySelector("#data-status");
  try {
    const response = await fetch("/intel-feed.json", { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error(String(response.status));
    const feed = await response.json();
    farmFeed = feed;
    renderRelic();
    if (!farmList.contains(document.activeElement) && !farmList.querySelector("details[open]")) renderFarm();
    snapshot = feed.world?.data || {};
    renderEvents(snapshot);
    renderDispatch(snapshot);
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
function renderRelic() {
  const details = document.querySelector("#relic-detail");
  const prefix = "#relic/";
  if (!location.hash.startsWith(prefix)) {
    details.replaceChildren();
    return;
  }
  let name;
  try {
    name = decodeURIComponent(location.hash.slice(prefix.length));
  } catch {
    return;
  }
  const feed = farmFeed?.drops?.data || {};
  const rewards = Object.entries(feed).flatMap(([slug, relics]) =>
    relics.filter((relic) => relic.name.toLowerCase() === name.toLowerCase()).map((relic) => ({ slug, relic })),
  );
  const sample = rewards[0]?.relic;
  details.innerHTML =
    "<article><h3>" +
    esc(name) +
    "</h3>" +
    (sample
      ? "<p>" +
        (sample.vaulted ? "Архивная по данным WFCD. Доступность источников может отличаться." : "Таблица добычи WFCD") +
        "</p><ul>" +
        sample.drops
          .map((drop) => "<li>" + esc(drop.location) + " · " + count.format(drop.chance) + "%</li>")
          .join("") +
        "</ul><h4>Награды нетронутой реликвии</h4><ul>" +
        rewards
          .map(({ slug, relic }) => {
            const row = farmFeed.history?.data.rows.find((item) => item.slug === slug);
            const title = row?.ru || row?.name || slug.replaceAll("_", " ");
            return (
              '<li><a href="intel.html#market?q=' +
              encodeURIComponent(row?.name || title) +
              '">' +
              esc(title) +
              "</a> · " +
              count.format(relic.rewardChance) +
              "%</li>"
            );
          })
          .join("") +
        "</ul>"
      : "<p>Нет данных о наградах для этой реликвии в каталоге.</p>") +
    "</article>";
  document.querySelector("#inventory").scrollIntoView();
}

function routeHome() {
  const route = location.hash;
  const legacy = {
    "#briefing": "#today",
    "#relic": "#inventory",
    "#set": "intel.html#market?sort=11",
    "#bounties": "#farm",
    "#bounties/market": "#farm",
    "#bounties/goals": "#farm",
    "#bounties/endgame": "#operations",
    "#bounties/traders": "intel.html#calendar",
    "#orders": "intel.html#market",
  };
  if (Object.hasOwn(legacy, route)) {
    location.replace(legacy[route]);
    return;
  }
  if (farmFeed) renderRelic();
}
window.addEventListener("hashchange", routeHome);
routeHome();
update();
setInterval(update, 300000);

setInterval(() => {
  if (document.hidden) return;
  for (const timer of document.querySelectorAll("#operations-grid [data-expiry]")) {
    if (timer.dataset.expiry) timer.textContent = timer.dataset.prefix + ends(timer.dataset.expiry);
  }
}, 1000);
