import { state } from "../../state.js";
import { escapeHTML } from "../../utils/escape_html.js";
import { farmLinkHtml, parseRelicName, resolveSetName } from "../../utils/farm_links.js";
import { loadFarmMarket } from "../../services/farms/farm_market.service.js";

const texts = {
  en: {
    tab: "What to farm", day: "Last full day", week: "7 days",
    active: "Prime items with active relics", all: "All items",
    period: "Period", filter: "Items", item: "Item", volume: "Sold", price: "Median price",
    source: "Where to farm", drops: "Wiki", set: "Set", relics: "Set relics", rank: "Rank", relic: "Relic",
    estimate: "Estimated from daily median prices, weighted by sales volume.",
    caption: "Ranked by completed sales on Warframe Market.",
    loading: "Loading market history…", error: "Market history is unavailable.",
    waiting: "Waiting for relic drop data…", empty: "No matching items.", retry: "Retry",
  },
  es: {
    tab: "Qué farmear", day: "Último día completo", week: "7 días",
    active: "Prime con reliquias activas", all: "Todos los objetos",
    period: "Período", filter: "Objetos", item: "Objeto", volume: "Vendidos", price: "Precio mediano",
    source: "Dónde farmear", drops: "Wiki", set: "Set", relics: "Reliquias del set", rank: "Rango", relic: "Reliquia",
    estimate: "Estimación a partir de las medianas diarias, ponderadas por volumen.",
    caption: "Ordenado por ventas completadas en Warframe Market.",
    loading: "Cargando el historial del mercado…", error: "No se pudo cargar el historial del mercado.",
    waiting: "Esperando las tablas de reliquias…", empty: "No hay objetos que coincidan.", retry: "Reintentar",
  },
  ru: {
    tab: "Что фармить", day: "Последние сутки", week: "7 дней",
    active: "Доступные праймы", all: "Все предметы",
    period: "Период", filter: "Предметы", item: "Предмет", volume: "Продано", price: "Медианная цена",
    source: "Где добыть", drops: "Вики", set: "Набор", relics: "Реликвии набора", rank: "Ранг", relic: "Реликвия",
    estimate: "Оценка по дневным медианам с учётом объёма продаж.",
    caption: "По объёму закрытых сделок на Warframe Market.",
    loading: "Загрузка истории рынка…", error: "Не удалось загрузить историю рынка.",
    waiting: "Загрузка данных о реликвиях…", empty: "Подходящих предметов нет.", retry: "Повторить",
  },
};

const russianRivens = {
  melee_riven_mod_veiled: "Нераскрытый мод разлома для ближнего боя",
  pistol_riven_mod_veiled: "Нераскрытый мод разлома для пистолета",
  rifle_riven_mod_veiled: "Нераскрытый мод разлома для винтовки",
  shotgun_riven_mod_veiled: "Нераскрытый мод разлома для дробовика",
};

let period = "week";
let filter = "active";
let renderVersion = 0;

export function farmMarketText() {
  return texts[state.currentLang] || texts.en;
}

function farmSources(row) {
  if (!row.prime) return { available: false, relics: [] };
  const isSet = / Set$/i.test(row.name);
  const set = isSet ? resolveSetName(row.name) : null;
  const parts = isSet ? (state.setsDatabase?.[set] || []) : [row.name];
  const byPart = parts.map(part => (state.itemsDatabase?.[part] || [])
    .map(source => source.relic.replace(/ Relic$/i, ""))
    .filter(name => (state.relicStatusDB?.[name] ?? state.relicStatusDB?.[`${name} Relic`]) === "active"));
  return {
    available: byPart.length > 0 && byPart.every(relics => relics.length > 0),
    relics: [...new Set(byPart.flat())].slice(0, 3),
    set,
  };
}

function renderRows(element, history) {
  const t = farmMarketText();
  const lang = state.currentLang;
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const dateFormat = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" });
  const from = period === "day" ? history.through : history.since;
  const dates = dateFormat.formatRange(new Date(from), new Date(history.through));
  const ranks = history.periods[period][filter === "all" ? "all" : "prime"];
  const rows = ranks.map(row => ({ row, sources: farmSources(row) }))
    .filter(entry => filter === "all" || entry.sources.available).slice(0, 30);
  const marketLanguage = ["es", "ru"].includes(lang) ? `${lang}/` : "";

  const body = rows.map(({ row, sources }, index) => {
    const ownRelic = / Relic$/i.test(row.name) ? parseRelicName(row.name) : null;
    const name = (lang === "ru" && (russianRivens[row.slug] || row.nameRu))
      || (ownRelic && `${t.relic} ${ownRelic}`) || row.name;
    const badge = / Set$/i.test(row.name) ? t.set : row.rank == null ? "" : `${t.rank} ${number.format(row.rank)}`;
    const farmLinks = sources.set
      ? farmLinkHtml(sources.set, "set", t.relics)
      : (ownRelic ? [ownRelic] : sources.relics).map(relic => farmLinkHtml(relic, "relic")).join("");
    const wiki = `https://wiki.warframe.com/w/Special:Search?search=${encodeURIComponent(row.name.replace(/ Set$/, ""))}`;
    return `<tr>
      <th scope="row"><div class="farm-market-item">
        <span class="farm-market-position">${number.format(index + 1)}</span>
        <div class="farm-market-name">
          <a href="https://warframe.market/${marketLanguage}items/${encodeURIComponent(row.slug)}/statistics"
            target="_blank" rel="noopener noreferrer" title="${escapeHTML(row.name)}">${escapeHTML(name)}</a>
          ${badge ? `<span class="farm-market-badge">${badge}</span>` : ""}
        </div>
      </div></th>
      <td class="farm-market-volume"><span class="farm-market-mobile-label">${t.volume}</span>${number.format(row.volume)}</td>
      <td class="farm-market-price"><span class="farm-market-mobile-label">${t.price}</span>
        <span>${row.price == null ? "—" : `${number.format(row.price)} <img src="assets/relic_contents/platinum.webp" alt="Pt" width="15" height="15">`}</span>
      </td>
      <td><div class="farm-market-sources">${farmLinks || `<a class="farm-market-wiki" href="${wiki}" target="_blank"
        rel="noopener noreferrer" aria-label="${t.source} · ${escapeHTML(name)}">${t.drops} ↗</a>`}</div></td>
    </tr>`;
  }).join("");

  const empty = filter === "active" && !Object.keys(state.relicStatusDB || {}).length ? t.waiting : t.empty;
  element.innerHTML = `<div class="farm-market-meta"><span>${dates} (UTC)</span>
    <a href="https://relics.run/" target="_blank" rel="noopener noreferrer">relics.run ↗</a></div>
    ${rows.length ? `<div class="farm-market-table"><table>
    <thead><tr><th scope="col">${t.item}</th><th scope="col">${t.volume}</th>
    <th scope="col"${period === "week" ? ` title="${t.estimate}"` : ""}>${t.price}</th>
    <th scope="col">${t.source}</th></tr></thead><tbody>${body}</tbody>
    </table></div>` : `<p class="farm-market-message">${empty}</p>`}`;
}

export async function renderFarmMarket() {
  const pane = document.getElementById("farm-market-container");
  if (!pane) return;
  const version = ++renderVersion;
  const t = farmMarketText();
  pane.innerHTML = `<header class="farm-market-header">
    <div><h2>${t.tab}</h2><p>${t.caption}</p></div>
    <div class="farm-market-controls">
    <label>${t.period} <select data-market-period><option value="day">${t.day}</option><option value="week">${t.week}</option></select></label>
    <label>${t.filter} <select data-market-filter><option value="active">${t.active}</option><option value="all">${t.all}</option></select></label>
    </div></header><div data-market-results aria-live="polite"><p class="farm-market-message">${t.loading}</p></div>`;
  const results = pane.querySelector("[data-market-results]");
  const periodSelect = pane.querySelector("[data-market-period]");
  const filterSelect = pane.querySelector("[data-market-filter]");
  periodSelect.value = period;
  filterSelect.value = filter;

  const history = await loadFarmMarket();
  if (version !== renderVersion) return;
  if (!history) {
    results.innerHTML = `<p>${t.error} <button type="button">${t.retry}</button></p>`;
    results.querySelector("button").onclick = renderFarmMarket;
    return;
  }
  periodSelect.onchange = () => {
    period = periodSelect.value;
    renderRows(results, history);
  };
  filterSelect.onchange = () => {
    filter = filterSelect.value;
    renderRows(results, history);
  };
  renderRows(results, history);
}
