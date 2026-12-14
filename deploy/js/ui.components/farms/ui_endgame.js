import { state } from "../../state.js";
import { escapeHTML } from "../../utils/escape_html.js";
import { loadEndgameMarket } from "../../services/farms/farm_market.service.js";

const words = {
  ru: {
    tab: "Эндгейм", market: "Рынок", builds: "Сборки и патчи",
    intro: "Торгуемые предметы, сборки для Стального пути и изменения меты.",
    weapons: "Ходовое оружие", mods: "Дорогие моды", items: "Все товары",
    search: "Предмет или мод", placeholder: "Куллерво, Torid, Blind Rage…",
    period: "Период", day: "Последние полные сутки", week: "7 дней",
    category: "Категория", all: "Все категории", weapon: "Оружие и наборы", mod: "Моды", arcane: "Мистификаторы", other: "Другие предметы",
    sort: "Сортировка", sold: "По продажам", price: "По цене", volume: "Продано", median: "Медиана, пл.", minimum: "Мин. объём", any: "Любой",
    item: "Предмет", rank: "Ранг", more: "Показать ещё", loading: "Загружаем сделки…",
    empty: "Сделок по этим фильтрам нет. Попробуйте другой период или категорию.",
    failure: "Не удалось загрузить историю сделок.", retry: "Повторить",
    note: "Закрытые сделки Warframe Market. Недельная цена рассчитана по дневным медианам с учётом объёма.",
    open: "Warframe Market ↗", source: "Источник ↗", checked: "Источники сверены 14 декабря 2026",
    patch: "Патчи Warframe ↗", weekly: "Ротации недели ↗", arbys: "Расписание арбитражей ↗",
  },
  en: {
    tab: "Endgame", market: "Market", builds: "Builds and patches",
    intro: "Tradeable items, Steel Path builds and changes to the meta.",
    weapons: "Best-selling weapons", mods: "High-priced mods", items: "All items",
    search: "Item or mod", placeholder: "Kullervo, Torid, Blind Rage…",
    period: "Period", day: "Latest complete day", week: "7 days",
    category: "Category", all: "All categories", weapon: "Weapons and sets", mod: "Mods", arcane: "Arcanes", other: "Other items",
    sort: "Sort", sold: "By sales", price: "By price", volume: "Sold", median: "Median, Pt", minimum: "Min. volume", any: "Any",
    item: "Item", rank: "Rank", more: "Show more", loading: "Loading trade history…",
    empty: "No trades match. Try another period or category.", failure: "Trade history is unavailable.",
    retry: "Retry", note: "Closed Warframe Market trades. Weekly prices use volume-weighted daily medians.",
    open: "Warframe Market ↗", source: "Source ↗", checked: "Sources checked December 14, 2026",
    patch: "Warframe patch notes ↗", weekly: "Weekly rotations ↗", arbys: "Arbitration schedule ↗",
  },
  es: {
    tab: "Endgame", market: "Mercado", builds: "Configuraciones y parches",
    intro: "Objetos comerciables, configuraciones para el Camino de Acero y cambios del meta.",
    weapons: "Armas más vendidas", mods: "Mods caros", items: "Todos los objetos",
    search: "Objeto o mod", placeholder: "Kullervo, Torid, Blind Rage…",
    period: "Período", day: "Último día completo", week: "7 días",
    category: "Categoría", all: "Todas", weapon: "Armas y sets", mod: "Mods", arcane: "Arcanos", other: "Otros objetos",
    sort: "Orden", sold: "Por ventas", price: "Por precio", volume: "Vendidos", median: "Mediana, pl.", minimum: "Volumen mín.", any: "Cualquiera",
    item: "Objeto", rank: "Rango", more: "Mostrar más", loading: "Cargando ventas…",
    empty: "No hay ventas que coincidan. Cambia el período o la categoría.",
    failure: "No se pudo cargar el historial.", retry: "Reintentar",
    note: "Ventas cerradas en Warframe Market. La semana pondera las medianas diarias por volumen.",
    open: "Warframe Market ↗", source: "Fuente ↗", checked: "Fuentes verificadas el 14 de diciembre de 2026",
    patch: "Parches de Warframe ↗", weekly: "Rotaciones semanales ↗", arbys: "Horario de arbitrajes ↗",
  },
};

const guides = [
  ["Torid Incarnon", "Торид Инкарнон", "Стальной путь · зачистка", "Steel Path · clearing", "Camino de Acero · limpieza",
    "Цепной луч. Вирус и огонь с Hunter Munitions. В сборке Point Strike сохраняет темп луча при гарантированных критах.",
    "Chaining beam. Viral and Heat with Hunter Munitions. Point Strike keeps beam fire rate when crits are already guaranteed.",
    "Rayo encadenado. Viral y Calor con Hunter Munitions. Point Strike conserva la cadencia con críticos garantizados.",
    "https://overframe.gg/build/1071711/torid/torid-weapon-build-steel-path-level-cap/"],
  ["Burston Prime Incarnon", "Бёрстон Прайм Инкарнон", "Каскад · Траксы и Демолисты", "Cascade · Thrax and Demolysts", "Cascada · Thrax y Demoledores",
    "У Ninjase есть два варианта: Primary Acuity для стабильных попаданий в голову и Galvanized Chamber для универсального применения.",
    "Ninjase compares Primary Acuity for consistent headshots with Galvanized Chamber for general use.",
    "Ninjase compara Primary Acuity para disparos a la cabeza con Galvanized Chamber para uso general.",
    "https://overframe.gg/build/505444/burston-prime/burston-incarnon-raw-viral-heat-tier-5-red-crit/"],
  ["Kullervo Prime + Rauta Prime", "Куллерво Прайм + Раута Прайм", "Стальной путь · ближний бой", "Steel Path · melee", "Camino de Acero · cuerpo a cuerpo",
    "Раута набирает комбо, Collective Curse связывает цели, а Wrathful Advance усиливает удар. В источнике используется Nami Solo Incarnon с Melee Influence.",
    "Use Rauta for combo, Collective Curse to link targets and Wrathful Advance to strike. The guide uses Nami Solo Incarnon with Melee Influence.",
    "Rauta acumula combo, Collective Curse vincula objetivos y Wrathful Advance remata. La guía usa Nami Solo Incarnon con Melee Influence.",
    "https://overframe.gg/build/1102014/kullervo-prime/high-range-steel-path-room-clearer-built-around-collective-curse/"],
  ["Vondar", "Вондар", "Tau · тест новой сборки", "Tau · early build", "Tau · configuración inicial",
    "Sensate Shell помогает собрать врагов эффектом Bind под альтернативный выстрел. В источнике есть тест на Стальном пути.",
    "Sensate Shell groups enemies via Bind for the alternate shot. The source tests the build on Steel Path.",
    "Sensate Shell agrupa enemigos con Bind para el disparo alternativo. Probada por el autor en Camino de Acero.",
    "https://lordsofgaming.net/2026/12/warframe-vondar-build-and-review/"],
  ["Shotgun Chipflip", "Орёл или решка для дробовика", "Tau · зависимость от хотфикса", "Tau · hotfix-sensitive", "Tau · pendiente de hotfix",
    "Digital Extremes подтвердили, что бесконечное накопление статусов — баг. Проверьте статус исправления, прежде чем вкладываться в эту связку.",
    "Digital Extremes confirmed infinitely stacking statuses are unintended. Check the hotfix status before investing in this interaction.",
    "Digital Extremes confirmó que la acumulación infinita de estados es un error. Comprueba el estado del arreglo antes de invertir.",
    "https://forums.warframe.com/topic/1536628-a-week-of-tau-thank-you-hotfix-priorities/?comment=13666031&do=findComment"],
];

const market = { period: "week", category: "weapon", sort: "sold", minSales: "1", query: "", limit: 20 };
let view = "market";
let version = 0;
const searchKey = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[_-]/g, " ");

export function endgameLabel() {
  return (words[state.currentLang] || words.en).tab;
}

export function openEndgameBuilds() {
  view = "builds";
  globalThis.navegarA?.({ tab: "bounties", ctx: "endgame" });
}

export function selectEndgameRows(rows, { period, category, sort, query, minSales = 1 }) {
  const tokens = searchKey(query).split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    if (row[period][0] < minSales || (category !== "all" && row.category !== category)) return false;
    if (sort === "price" && row[period][1] == null) return false;
    const haystack = searchKey(`${row.name} ${row.nameRu ?? ""} ${row.slug}`);
    return tokens.every(token => haystack.includes(token));
  }).sort((a, b) => {
    const [aVolume, aPrice] = a[period];
    const [bVolume, bPrice] = b[period];
    return (sort === "price" ? bPrice - aPrice : bVolume - aVolume) || bVolume - aVolume || a.name.localeCompare(b.name);
  });
}

function buildCards(t, lang) {
  const offset = lang === "ru" ? 0 : lang === "es" ? 2 : 1;
  return `<p class="eg-meta">${t.checked}</p><div class="eg-cards">${guides.map(g => `
    <article class="eg-card"><span>${g[2 + offset]}</span><h3>${g[lang === "ru" ? 1 : 0]}</h3>
    <p>${g[5 + offset]}</p><a href="${g[8]}" target="_blank" rel="noopener noreferrer">${t.source}</a></article>`).join("")}</div>
    <div class="eg-links"><a href="https://www.warframe.com/en/patch-notes/pc" target="_blank" rel="noopener noreferrer">${t.patch}</a>
    <a href="https://www.warframelive.com/" target="_blank" rel="noopener noreferrer">${t.weekly}</a>
    <a href="https://browse.wf/arbys" target="_blank" rel="noopener noreferrer">${t.arbys}</a></div>`;
}

function marketRows(root, history, t, lang) {
  const rows = selectEndgameRows(history.rows, market);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" });
  const start = market.period === "day" ? history.through : history.since;
  const dates = date.formatRange(new Date(start), new Date(history.through));
  const locale = lang === "ru" || lang === "es" ? `${lang}/` : "";
  root.innerHTML = `<p class="eg-meta">${dates} (UTC) · ${t.note} <a href="https://relics.run/" target="_blank" rel="noopener noreferrer">relics.run ↗</a></p>
    ${rows.length ? `<div class="eg-table"><table><thead><tr><th>${t.item}</th><th>${t.volume}</th><th>${t.median}</th></tr></thead><tbody>
      ${rows.slice(0, market.limit).map(row => {
        const [volume, price] = row[market.period];
        const name = lang === "ru" && row.nameRu || row.name;
        const variant = [row.rank == null ? "" : `${t.rank} ${row.rank}`, row.subtype === "unrevealed" ? "" : row.subtype].filter(Boolean).join(" · ");
        return `<tr><th scope="row"><a href="https://warframe.market/${locale}items/${encodeURIComponent(row.slug)}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(row.name)}">${escapeHTML(name)} ↗</a>
        <small>${t[row.category]}${variant ? ` · ${escapeHTML(variant)}` : ""}</small></th>
        <td>${number.format(volume)}</td><td>${price == null ? "—" : number.format(price)}</td></tr>`;
      }).join("")}</tbody></table></div>` : `<p>${t.empty}</p>`}
    ${rows.length > market.limit ? `<button type="button" data-eg-more>${t.more}</button>` : ""}`;
  const more = root.querySelector("[data-eg-more]");
  if (more) more.onclick = () => {
    market.limit += 20;
    marketRows(root, history, t, lang);
    (root.querySelector("[data-eg-more]") || root.querySelector("table a:last-of-type"))?.focus();
  };
}

export async function renderEndgame() {
  const pane = document.getElementById("endgame-container");
  if (!pane) return;
  const id = ++version;
  const lang = state.currentLang || "en";
  const t = words[lang] || words.en;
  pane.innerHTML = `<header class="eg-header"><div><h2>${t.tab}</h2><p>${t.intro}</p></div><div class="eg-actions">
    <button type="button" data-eg-view="market" aria-pressed="${view === "market"}">${t.market}</button>
    <button type="button" data-eg-view="builds" aria-pressed="${view === "builds"}">${t.builds}</button>
    </div></header><div data-eg-content></div>`;
  const content = pane.querySelector("[data-eg-content]");
  for (const button of pane.querySelectorAll("[data-eg-view]")) button.onclick = () => {
    if (view === button.dataset.egView) return;
    view = button.dataset.egView;
    renderEndgame();
    pane.querySelector(`[data-eg-view="${view}"]`)?.focus();
  };
  if (view === "builds") {
    content.innerHTML = buildCards(t, lang);
    return;
  }
  content.innerHTML = `<div class="eg-actions eg-presets">
    <button type="button" data-eg-preset="weapon">${t.weapons}</button>
    <button type="button" data-eg-preset="mod">${t.mods}</button>
    <button type="button" data-eg-preset="all">${t.items}</button>
    <a href="https://warframe.market/" target="_blank" rel="noopener noreferrer">${t.open}</a>
    </div><div class="eg-controls">
    <label>${t.search}<input type="search" data-eg="query" placeholder="${t.placeholder}"></label>
    <label>${t.period}<select data-eg="period"><option value="day">${t.day}</option><option value="week">${t.week}</option></select></label>
    <label>${t.category}<select data-eg="category">${["all", "weapon", "mod", "arcane", "other"].map(key => `<option value="${key}">${t[key]}</option>`).join("")}</select></label>
    <label>${t.sort}<select data-eg="sort"><option value="sold">${t.sold}</option><option value="price">${t.price}</option></select></label>
    <label>${t.minimum}<select data-eg="minSales"><option value="1">${t.any}</option><option value="3">3+</option><option value="10">10+</option><option value="50">50+</option></select></label>
    </div><div data-eg-results><p role="status">${t.loading}</p></div>`;
  const results = content.querySelector("[data-eg-results]");
  const inputs = [...content.querySelectorAll("[data-eg]")];
  for (const input of inputs) input.value = market[input.dataset.eg];
  const history = await loadEndgameMarket();
  if (id !== version) return;
  if (!history) {
    results.innerHTML = `<p role="status">${t.failure}</p><button type="button">${t.retry}</button>`;
    results.querySelector("button").onclick = renderEndgame;
    return;
  }
  const update = () => {
    market.limit = 20;
    marketRows(results, history, t, lang);
  };
  for (const input of inputs) input.addEventListener(input.type === "search" ? "input" : "change", () => {
    const key = input.dataset.eg;
    if (key === "query" && !market.query.trim() && input.value.trim()) {
      market.category = "all";
      content.querySelector('[data-eg="category"]').value = "all";
    }
    market[key] = input.value;
    update();
  });
  for (const button of content.querySelectorAll("[data-eg-preset]")) button.onclick = () => {
    market.category = button.dataset.egPreset;
    market.sort = market.category === "mod" ? "price" : "sold";
    market.minSales = market.category === "mod" ? "3" : "1";
    market.query = "";
    for (const input of inputs) input.value = market[input.dataset.eg];
    update();
  };
  update();
}
