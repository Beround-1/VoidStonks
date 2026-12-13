import { state } from "../../state.js";
import { escapeHTML } from "../../utils/escape_html.js";
import { farmLinkHtml, resolveSetName } from "../../utils/farm_links.js";
import { loadFarmMarket } from "../../services/farms/farm_market.service.js";

const texts = {
  en: {
    tab: "What to farm", day: "Last complete day", week: "Last 7 days",
    active: "Prime items with active relics", all: "All items",
    period: "Period", filter: "Items", item: "Item", volume: "Sold", price: "Est. median (pl.)",
    source: "Where to farm", drops: "Drop sources",
    loading: "Loading market history…", error: "Market history is unavailable.",
    waiting: "Waiting for relic drop data…", empty: "No matching items.", retry: "Retry",
  },
  es: {
    tab: "Qué farmear", day: "Último día completo", week: "Últimos 7 días",
    active: "Prime con reliquias activas", all: "Todos los objetos",
    period: "Período", filter: "Objetos", item: "Objeto", volume: "Vendidos", price: "Mediana est. (pl.)",
    source: "Dónde farmear", drops: "Fuentes de obtención",
    loading: "Cargando el historial del mercado…", error: "No se pudo cargar el historial del mercado.",
    waiting: "Esperando las tablas de reliquias…", empty: "No hay objetos que coincidan.", retry: "Reintentar",
  },
  ru: {
    tab: "Что фармить", day: "Последние полные сутки", week: "Последние 7 дней",
    active: "Прайм с доступными реликвиями", all: "Все предметы",
    period: "Период", filter: "Предметы", item: "Предмет", volume: "Продано", price: "Оценка медианы (пл.)",
    source: "Где добыть", drops: "Источники добычи",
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

  const body = rows.map(({ row, sources }) => {
    const name = (lang === "ru" && russianRivens[row.slug]) || row.name;
    const rank = row.rank === null ? "" : ` · R${number.format(row.rank)}`;
    const subtype = row.subtype ? ` · ${escapeHTML(row.subtype)}` : "";
    const farmLinks = sources.set
      ? farmLinkHtml(sources.set, "set")
      : sources.relics.map(relic => farmLinkHtml(relic, "relic")).join(", ");
    const wiki = `https://wiki.warframe.com/w/Special:Search?search=${encodeURIComponent(row.name.replace(/ Set$/, ""))}`;
    return `<tr>
      <th scope="row"><a href="https://warframe.market/${marketLanguage}items/${encodeURIComponent(row.slug)}/statistics"
        target="_blank" rel="noopener noreferrer">${escapeHTML(name)}</a>${rank}${subtype}</th>
      <td>${number.format(row.volume)}</td>
      <td>${row.price === null ? "—" : number.format(row.price)}</td>
      <td>${farmLinks || `<a href="${wiki}" target="_blank" rel="noopener noreferrer">${t.drops}</a>`}</td>
    </tr>`;
  }).join("");

  const empty = filter === "active" && !Object.keys(state.relicStatusDB || {}).length ? t.waiting : t.empty;
  element.innerHTML = `<p>${dates} (UTC) · <a href="https://relics.run/" target="_blank" rel="noopener noreferrer">Warframe Market / relics.run</a></p>
    ${rows.length ? `<div class="farm-market-table"><table>
    <thead><tr><th scope="col">${t.item}</th><th scope="col">${t.volume}</th>
    <th scope="col">${t.price}</th><th scope="col">${t.source}</th></tr></thead><tbody>${body}</tbody>
    </table></div>` : `<p>${empty}</p>`}`;
}

export async function renderFarmMarket() {
  const pane = document.getElementById("farm-market-container");
  if (!pane) return;
  const version = ++renderVersion;
  const t = farmMarketText();
  pane.innerHTML = `<h2>${t.tab}</h2><div class="farm-market-controls">
    <label>${t.period} <select data-market-period><option value="day">${t.day}</option><option value="week">${t.week}</option></select></label>
    <label>${t.filter} <select data-market-filter><option value="active">${t.active}</option><option value="all">${t.all}</option></select></label>
    </div><div data-market-results aria-live="polite"><p>${t.loading}</p></div>`;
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
