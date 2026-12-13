import { state } from "../../state.js";
import { escapeHTML } from "../../utils/escape_html.js";
import { farmLinkHtml, parseRelicName, resolveSetName } from "../../utils/farm_links.js";
import { farmMarketMetrics, loadFarmMarket } from "../../services/farms/farm_market.service.js";
import { fetchAllFissures } from "../../services/farms/fissures.service.js";

const texts = {
  en: {
    tab: "What to farm", day: "Last full day", week: "7 days",
    active: "Prime items with active relics", all: "All items",
    period: "Period", filter: "Items", item: "Item", volume: "Sold", price: "Median price",
    source: "Where to farm", drops: "Wiki", set: "Set", relics: "Set relics", rank: "Rank", relic: "Relic",
    estimate: "Estimated from daily median prices, weighted by sales volume.",
    caption: "Ranked by completed sales on Warframe Market.",
    pro: "Pro", sort: "Sort by", metrics: "Market signals", demand: "Demand", rate: "Pt/hr", premium: "Set premium",
    methodology: "How these numbers are calculated",
    demandHelp: "Latest full day compared with the preceding six days. The baseline needs at least 30 sales.",
    rateHelp: "Estimated gross platinum per hour of opening relics you already have, using current fissures and your relic refinement and squad settings. Assumes everyone opens the same relic. Excludes time spent getting relics, traces and finding buyers.",
    rateFallback: "≈ uses a five-minute run where no current fissure is available.",
    premiumHelp: "Median set price minus the sum of the component median prices for the selected period.",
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
    pro: "Pro", sort: "Ordenar por", metrics: "Indicadores", demand: "Demanda", rate: "Pl./h", premium: "Prima del set",
    methodology: "Cómo se calculan los indicadores",
    demandHelp: "Último día completo frente a los seis anteriores. Se requieren al menos 30 ventas en esos seis días.",
    rateHelp: "Platino bruto estimado por hora abriendo reliquias que ya tienes, con las fisuras activas y tu ajuste de refinamiento y escuadrón. Todos abren la misma reliquia. Excluye el tiempo de conseguir reliquias, vestigios y compradores.",
    rateFallback: "≈ usa una partida de cinco minutos cuando no hay una fisura activa disponible.",
    premiumHelp: "Mediana del precio del set menos la suma de las medianas de sus piezas en el período seleccionado.",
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
    pro: "Профи", sort: "Сортировка", metrics: "Аналитика", demand: "Спрос", rate: "Пл./ч", premium: "Наценка",
    methodology: "Как считаются показатели",
    demandHelp: "Продажи за последние полные сутки относительно среднего за предыдущие шесть дней. Для сравнения нужно не меньше 30 продаж за эти шесть дней.",
    rateHelp: "Оценка выручки за час открытия уже имеющихся реликвий в активных разрывах. Учитываются ваши настройки улучшения и размера отряда. Все участники открывают одинаковую реликвию. Время добычи реликвий, следов Бездны и поиска покупателей не включено.",
    rateFallback: "≈ означает расчёт для пятиминутного забега, если нет данных об активном разрыве.",
    premiumHelp: "Медианная цена набора минус сумма медианных цен всех его деталей за выбранный период.",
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
let pro = false;
let order = "volume";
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

function renderRows(element, history, fissures) {
  const t = farmMarketText();
  const lang = state.currentLang;
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const signed = new Intl.NumberFormat(lang, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const dateFormat = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" });
  const from = period === "day" ? history.through : history.since;
  const dates = dateFormat.formatRange(new Date(from), new Date(history.through));
  const { all, prime } = history.periods[period];
  const variant = ({ slug, rank, subtype }) => JSON.stringify([slug, rank, subtype]);
  const ranks = filter === "active" ? prime : pro
    ? [...new Map([...all, ...prime].map(row => [variant(row), row])).values()] : all;
  const measure = pro ? farmMarketMetrics(prime, fissures) : null;
  const rows = ranks.map(row => ({ row, sources: farmSources(row) }))
    .filter(entry => filter === "all" || entry.sources.available);
  if (measure) {
    for (const entry of rows) entry.metrics = measure(entry.row, entry.sources.set);
    rows.sort((a, b) => {
      const first = a.metrics[order] ?? (order === "volume" ? a.row.volume : -Infinity);
      const second = b.metrics[order] ?? (order === "volume" ? b.row.volume : -Infinity);
      return (second - first) || (b.row.volume - a.row.volume);
    });
  }
  const marketLanguage = ["es", "ru"].includes(lang) ? `${lang}/` : "";

  const body = rows.slice(0, 30).map(({ row, sources, metrics }, index) => {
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
      ${metrics ? `<td class="farm-market-pro-cell"><dl class="farm-market-signals">
        <div><dt>${t.demand}</dt><dd>${metrics.demand == null ? "—" : `×${number.format(metrics.demand)}`}</dd></div>
        <div><dt>${t.rate}</dt><dd${metrics.rateUsesReference ? ` title="${t.rateFallback}"` : ""}>
          ${metrics.rate == null ? "—" : `${metrics.rateUsesReference ? "≈" : ""}${number.format(metrics.rate)}`}</dd></div>
        <div><dt>${t.premium}</dt><dd>${metrics.premium == null ? "—" : signed.format(metrics.premium)}</dd></div>
      </dl></td>` : ""}
    </tr>`;
  }).join("");

  const empty = filter === "active" && !Object.keys(state.relicStatusDB || {}).length ? t.waiting : t.empty;
  element.innerHTML = `<div class="farm-market-meta"><span>${dates} (UTC)</span>
    <a href="https://relics.run/" target="_blank" rel="noopener noreferrer">relics.run ↗</a></div>
    ${rows.length ? `<div class="farm-market-table${pro ? " farm-market-table-pro" : ""}"><table>
    <thead><tr><th scope="col">${t.item}</th><th scope="col">${t.volume}</th>
    <th scope="col"${period === "week" ? ` title="${t.estimate}"` : ""}>${t.price}</th>
    <th scope="col">${t.source}</th>${pro ? `<th scope="col">${t.metrics}</th>` : ""}</tr></thead><tbody>${body}</tbody>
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
    <label class="farm-market-pro-toggle"><input type="checkbox" data-market-pro ${pro ? "checked" : ""}> ${t.pro}</label>
    <label data-market-sort-label class="${pro ? "" : "hidden"}">${t.sort}
      <select data-market-sort><option value="volume">${t.volume}</option><option value="demand">${t.demand}</option>
      <option value="rate">${t.rate}</option><option value="premium">${t.premium}</option></select>
    </label>
    </div></header>
    <details class="farm-market-method${pro ? "" : " hidden"}" data-market-method>
      <summary>${t.methodology}</summary><dl>
        <div><dt>${t.demand}</dt><dd>${t.demandHelp}</dd></div>
        <div><dt>${t.rate}</dt><dd>${t.rateHelp} ${t.rateFallback}</dd></div>
        <div><dt>${t.premium}</dt><dd>${t.premiumHelp}</dd></div>
      </dl>
    </details>
    <div data-market-results aria-live="polite"><p class="farm-market-message">${t.loading}</p></div>`;
  const results = pane.querySelector("[data-market-results]");
  const periodSelect = pane.querySelector("[data-market-period]");
  const filterSelect = pane.querySelector("[data-market-filter]");
  const proToggle = pane.querySelector("[data-market-pro]");
  const sortSelect = pane.querySelector("[data-market-sort]");
  const sortLabel = pane.querySelector("[data-market-sort-label]");
  const method = pane.querySelector("[data-market-method]");
  periodSelect.value = period;
  filterSelect.value = filter;
  sortSelect.value = order;

  const history = await loadFarmMarket();
  if (version !== renderVersion) return;
  if (!history) {
    results.innerHTML = `<p>${t.error} <button type="button">${t.retry}</button></p>`;
    results.querySelector("button").onclick = renderFarmMarket;
    return;
  }
  let fissures = [];
  const updateRows = () => renderRows(results, history, fissures);
  async function loadFissures() {
    fissures = await fetchAllFissures();
    if (version === renderVersion && pro) updateRows();
  }

  periodSelect.onchange = () => {
    period = periodSelect.value;
    updateRows();
  };
  filterSelect.onchange = () => {
    filter = filterSelect.value;
    updateRows();
  };
  sortSelect.onchange = () => {
    order = sortSelect.value;
    updateRows();
  };
  proToggle.onchange = () => {
    pro = proToggle.checked;
    sortLabel.classList.toggle("hidden", !pro);
    method.classList.toggle("hidden", !pro);
    updateRows();
    if (pro) loadFissures();
  };
  updateRows();
  if (pro) loadFissures();
}
