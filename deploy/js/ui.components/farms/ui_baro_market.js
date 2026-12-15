import { state } from "../../state.js";
import { escapeHTML as esc } from "../ui_components.js";
import { serverNow } from "../../services/server_clock.service.js";
import { loadBaroMarket, loadBaroWatch, saveBaroWatch } from "../../services/farms/baro_market.service.js";

const COPY = {
  ru: {
    title: "Баро и рынок", intro: "История визитов, сделки в платине и просадки после возвращения предметов.",
    last: "Ассортимент", signals: "Ценовые сигналы", rebounds: "Восстановление цены", watch: "Мой список", live: "Текущий визит · подтверждено игрой",
    archive: "Архив визитов", search: "Найти предмет", dated: "Данные по", trades: "продаж за 3 суток", per: "пл. / 100 дук.",
    cost: "дук.", credits: "кр.", more: "История цены", prices: "Дневные медианы сделок за последние 98 дней",
    add: "В список", remove: "Из списка", empty: "Нет предметов для этого фильтра.",
    rise: "Цена растёт", fall: "Цена снижается", risk: "Риск падения при возврате", brought: "Баро привёз · риск просадки", lastSeen: "Последняя поставка",
    before: "До визита", after: "После визита", afterWeek: "Через 7–10 дней", visits: "визитов с ценой",
    dropped: "с просадкой ≥10%", recovery: "восстановлений до прежней цены", change: "к предыдущим 3 суткам",
    sample: "Ретропроверка", hits: "просадок от 10%", weak: "Слишком мало исторических сигналов для оценки точности.",
    unavailable: "Статистика Баро пока недоступна.", loading: "Сверяем визиты с рынком…", stale: "Данные устарели. Ценовые сигналы скрыты.",
    method: "До визита считаем дни −3…−1, после — +1…+3 по UTC. Цена окна — взвешенная по объёму оценка медианы. Сигнал требует минимум двух визитов с данными и просадки от 10% хотя бы в 75% случаев. Будущий ассортимент заранее неизвестен.",
    sort: "Сортировка", volume: "Объём продаж", yield: "Платина за дукаты", value: "Цена в платине", noPrice: "Мало сделок",
  },
  en: {
    title: "Baro Market", intro: "Past inventories, platinum sales and price drops after restocks.",
    last: "Inventory", signals: "Price signals", rebounds: "Price recovery", watch: "Watchlist", live: "Current visit · confirmed in game",
    archive: "Visit archive", search: "Find an item", dated: "Data through", trades: "sales in 3 days", per: "p / 100 duc.",
    cost: "duc.", credits: "cr.", more: "Price history", prices: "Daily sale medians over the last 98 days",
    add: "Watch", remove: "Unwatch", empty: "No items match this filter.",
    rise: "Price rising", fall: "Price falling", risk: "Drop risk if restocked", brought: "Restocked · drop risk", lastSeen: "Last offered",
    before: "Before", after: "After", afterWeek: "Days 7–10", visits: "visits with prices",
    dropped: "dropped ≥10%", recovery: "recoveries to previous price", change: "vs. the prior 3 days",
    sample: "Historical check", hits: "drops of at least 10%", weak: "Too few historical signals to estimate accuracy.",
    unavailable: "Baro statistics are temporarily unavailable.", loading: "Matching visits to market history…", stale: "Prices are stale. Price signals are hidden.",
    method: "UTC days −3 to −1 vs. +1 to +3. Period prices are volume-weighted median estimates. A signal needs at least two visits with data and a 10% drop in at least 75% of cases. Upcoming inventory is unknown.",
    sort: "Sort", volume: "Sales volume", yield: "Platinum per ducat", value: "Platinum price", noPrice: "Too few sales",
  },
  es: {
    title: "Baro y mercado", intro: "Historial de visitas, ventas y caídas tras la reposición.",
    last: "Inventario", signals: "Señales", rebounds: "Recuperación", watch: "Mi lista", live: "Visita actual · confirmada en el juego",
    archive: "Archivo de visitas", search: "Buscar objeto", dated: "Datos hasta", trades: "ventas en 3 días", per: "pl / 100 duc.",
    cost: "duc.", credits: "cr.", more: "Historial de precios", prices: "Medianas diarias de ventas de los últimos 98 días",
    add: "Seguir", remove: "Dejar de seguir", empty: "No hay objetos para este filtro.",
    rise: "Precio al alza", fall: "Precio a la baja", risk: "Riesgo de caída si vuelve", brought: "Repuesto · riesgo de caída", lastSeen: "Última oferta",
    before: "Antes", after: "Después", afterWeek: "Días 7–10", visits: "visitas con precios",
    dropped: "caídas ≥10%", recovery: "recuperaciones al precio anterior", change: "frente a los 3 días anteriores",
    sample: "Prueba histórica", hits: "caídas de al menos 10%", weak: "Hay muy pocas señales históricas para estimar la precisión.",
    unavailable: "Las estadísticas de Baro no están disponibles.", loading: "Comparando visitas y ventas…", stale: "Precios desactualizados. Se ocultan las señales.",
    method: "Días UTC −3 a −1 frente a +1 a +3. Estimación de la mediana ponderada por volumen. La señal requiere al menos dos visitas con datos y caídas del 10% en al menos el 75% de los casos. Se desconoce el próximo inventario.",
    sort: "Orden", volume: "Volumen", yield: "Platino por ducado", value: "Precio en platino", noPrice: "Pocas ventas",
  },
};

const chartCopy = {
  ru: { open: "На график", label: "Цена по сделкам", events: "Визиты Баро", visit: "Визит Баро" },
  en: { open: "Show on chart", label: "Sale prices", events: "Baro visits", visit: "Baro visit" },
  es: { open: "Ver en el gráfico", label: "Precios de venta", events: "Visitas de Baro", visit: "Visita de Baro" },
};

const prefs = { mode: "visit", visit: "", query: "", sort: "volume" };
const key = row => `${row.slug}:${row.rank ?? ""}`;
const normalized = name => String(name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const format = value => new Intl.NumberFormat(state.currentLang, { maximumFractionDigits: 1 }).format(value);
const delta = value => `${value > 0 ? "+" : ""}${format(value)}%`;

function marketDesk(root, row, t, labels) {
  root.hidden = !row;
  if (!row) return;
  const name = state.currentLang === "ru" ? row.ru || row.name : row.name;
  const last = row.series.at(-1);
  const start = Math.max(Date.parse(row.series[0].date), Date.parse(last.date) - 89 * 86400000);
  const end = Date.parse(last.date);
  const samples = row.series.filter(day => Date.parse(day.date) >= start);
  const visits = row.visits.filter(date => Date.parse(date) >= start && Date.parse(date) <= end);
  const comparisons = row.editions.filter(visit => visits.includes(visit.date)).reverse();
  root.innerHTML = `<header><h4>${esc(name)}${row.rank === null ? "" : ` · R${row.rank}`}</h4><p>${labels.label}</p></header>
    <canvas width="860" height="250" role="img" aria-label="${labels.label}: ${samples[0].date} – ${last.date}"></canvas>
    <div class="baro-desk-axis"><time>${samples[0].date}</time><span>${labels.visit}</span><time>${last.date}</time></div>
    ${comparisons.length ? `<label>${labels.events} <select>${comparisons.map(visit => `<option>${visit.date}</option>`).join("")}</select></label>` : ""}
    <p class="baro-desk-readout"></p>`;
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const readout = root.querySelector(".baro-desk-readout");
  const chooser = root.querySelector("select");
  const low = Math.min(...samples.map(day => day.price));
  const high = Math.max(...samples.map(day => day.price));
  const x = date => 62 + (Date.parse(date) - start) / Math.max(end - start, 86400000) * 775;
  const y = price => 225 - (price - low) / Math.max(high - low, 1) * 200;
  function draw(sample) {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = "17px system-ui";
    ctx.lineWidth = 1;
    for (let tick = 0; tick <= 4; tick++) {
      const price = low + (high - low) * tick / 4;
      const height = 225 - 50 * tick;
      ctx.strokeStyle = "#554739";
      ctx.fillStyle = "#d9c7ae";
      ctx.beginPath();
      ctx.moveTo(62, height);
      ctx.lineTo(837, height);
      ctx.stroke();
      ctx.fillText(format(price), 5, height + 5);
      if (high === low) break;
    }
    for (const visit of visits) {
      ctx.strokeStyle = visit === chooser?.value ? "#f2a772" : "#815a43";
      const marker = x(visit);
      ctx.beginPath();
      ctx.moveTo(marker, 25);
      ctx.lineTo(marker, 225);
      ctx.stroke();
    }
    ctx.strokeStyle = "#f6d4a1";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const [index, day] of samples.entries()) {
      const prev = samples[index - 1];
      if (!prev || Date.parse(day.date) - Date.parse(prev.date) > 86400000) ctx.moveTo(x(day.date), y(day.price));
      else ctx.lineTo(x(day.date), y(day.price));
    }
    ctx.stroke();
    ctx.fillStyle = "#fff1d8";
    ctx.beginPath();
    ctx.arc(x(sample.date), y(sample.price), 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  function update(sample = last) {
    draw(sample);
    const comparison = comparisons.find(visit => visit.date === chooser?.value);
    const summary = comparison ? ` · ${t.before} ${format(comparison.before.price)} p → ${t.after} ${format(comparison.after.price)} p (${delta(comparison.change)})` : "";
    readout.textContent = `${sample.date} · ${format(sample.price)} p · ×${format(sample.volume)}${summary}`;
  }
  canvas.onpointermove = event => {
    const bounds = canvas.getBoundingClientRect();
    const offset = (event.clientX - bounds.left) * canvas.width / bounds.width;
    const nearest = samples.reduce((best, day) => Math.abs(x(day.date) - offset) < Math.abs(x(best.date) - offset) ? day : best);
    update(nearest);
  };
  canvas.onpointerleave = () => update();
  if (chooser) chooser.onchange = () => update();
  update();
}
function chart(row, t) {
  const visitDates = new Set(row.visits);
  const chartStart = new Date(Date.parse(row.series.at(-1).date) - 97 * 86400000).toISOString().slice(0, 10);
  const windowStart = row.series[0].date > chartStart ? row.series[0].date : chartStart;
  const data = new Map(row.series.map(day => [day.date, day]));

  const first = Date.parse(windowStart);
  const days = Math.round((Date.parse(row.series.at(-1).date) - first) / 86400000) + 1;
  const max = Math.max(...row.series.filter(day => day.date >= windowStart).map(day => day.price));
  const bars = Array.from({ length: days }, (_, i) => {
    const date = new Date(first + i * 86400000).toISOString().slice(0, 10);
    const sample = data.get(date);
    const label = sample ? `${date} · ${format(sample.price)} p · ×${sample.volume}` : date;
    return `<span class="${visitDates.has(date) ? "baro-chart-visit" : ""}" style="--bar:${sample ? 6 + sample.price / max * 84 : 0}%" title="${esc(label)}"></span>`;
  }).join("");
  return `<div class="baro-chart" role="img" aria-label="${esc(t.prices)}">${bars}</div>
    <div class="baro-axis"><time>${windowStart}</time><time>${row.series.at(-1).date}</time></div>`;
}

function card(row, t, stale, liveNames, watch, labels) {
  const name = state.currentLang === "ru" ? row.ru || row.name : row.name;
  const cost = row.liveCost || row;
  const warn = !stale && row.repeatedDrop;
  const saved = watch.has(key(row));
  const moving = !stale && Math.abs(row.change ?? 0) >= 10;
  return `<article class="baro-item">
    <div class="baro-item-head"><div>
      <a href="https://warframe.market/items/${encodeURIComponent(row.slug)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>
      ${row.rank === null ? "" : `<span class="baro-rank">R${row.rank}</span>`}
      <div class="baro-muted">${format(cost.ducats)} ${t.cost} · ${format(cost.credits)} ${t.credits} · ${t.lastSeen} ${row.last}</div>
    </div><button type="button" data-watch="${esc(key(row))}" aria-pressed="${saved}">${saved ? "★" : "☆"} ${saved ? t.remove : t.add}</button></div>
    ${warn ? `<div class="baro-risk">${liveNames.has(normalized(row.name)) ? t.brought : t.risk} · ${delta(row.typical)} · ${row.drops}/${row.editions.length} ${t.dropped}</div>` : ""}
    ${moving ? `<div class="baro-move ${row.change < 0 ? "baro-move-down" : ""}">${row.change > 0 ? "↗" : "↘"} ${row.change > 0 ? t.rise : t.fall} · ${delta(row.change)} ${t.change}</div>` : ""}
    <div class="baro-metrics">${row.now ? `<strong>${format(row.now.price)} p</strong>
      <span>${format(row.now.volume)} ${t.trades}</span>
      ${!row.rank && cost.ducats > 0 ? `<span>${format(row.now.price / cost.ducats * 100)} ${t.per}</span>` : ""}
      ${row.change !== null && !moving ? `<span>${delta(row.change)} ${t.change}</span>` : ""}` : `<span>${t.noPrice}</span>`}</div>
    ${prefs.mode === "recovery" ? `<div class="baro-move">${row.recovery}/${row.recoverySamples} ${t.recovery} · ${t.afterWeek}</div>` : ""}
    ${row.series.length ? `<button type="button" class="baro-show-chart" data-chart-key="${esc(key(row))}">${labels.open}</button><details><summary>${t.more}</summary>
      ${chart(row, t)}
      ${row.editions.length ? `<p class="baro-muted">${row.editions.length} ${t.visits} · ${row.drops} ${t.dropped}
        ${row.recoverySamples ? `· ${row.recovery}/${row.recoverySamples} ${t.recovery}` : ""}</p>
        <ul class="baro-comparisons">${row.editions.slice().reverse().map(visit => `<li><time>${visit.date}</time>
          <span>${t.before} ${format(visit.before.price)} p → ${t.after} ${format(visit.after.price)} p (${delta(visit.change)})
          ${visit.recovery ? `· ${t.afterWeek} ${format(visit.recovery.price)} p` : ""}</span></li>`).join("")}</ul>` : ""}
    </details>` : ""}
  </article>`;
}

export async function hydrateBaroMarket(root, baro, nameOf, jump) {
  if (!root) return;
  const t = COPY[state.currentLang] || COPY.en;
  const labels = chartCopy[state.currentLang] || chartCopy.en;
  if (jump) {
    jump.textContent = t.title;
    jump.onclick = () => { root.scrollIntoView({ block: "start" }); root.focus({ preventScroll: true }); };
  }
  root.innerHTML = `<h3>${t.title}</h3><p class="baro-muted">${t.loading}</p>`;
  let data, watch;
  try { [data, watch] = await Promise.all([loadBaroMarket(), loadBaroWatch()]); } catch {
    root.innerHTML = `<h3>${t.title}</h3><p class="baro-muted">${t.unavailable}</p>`;
    return;
  }
  if (!root.isConnected) return;
  const now = serverNow();
  const active = Date.parse(baro?.activation) <= now && now < Date.parse(baro?.expiry);
  const liveNames = new Map((active && Array.isArray(baro.inventory) ? baro.inventory : [])
    .map(entry => [normalized(nameOf(entry)), entry]));
  const liveDate = active ? new Date(baro.activation).toISOString().slice(0, 10) : null;
  const recentVisits = [...new Set([...(liveNames.size ? [liveDate] : []), ...data.visits])].slice(0, 18);
  const stale = now - Date.parse(data.asOf) > 4 * 86400000;
  root.innerHTML = `<div class="baro-relay"><h3>${t.title}</h3><p class="baro-muted">${t.intro} · ${t.dated} <time>${esc(data.asOf)}</time> UTC</p></div>
    ${stale ? `<p class="baro-risk">${t.stale}</p>` : ""}
    <div class="baro-controls" role="group" aria-label="${t.title}">
      <button type="button" data-mode="visit">${t.last}</button>
      <button type="button" data-mode="signals">${t.signals}</button>
      <button type="button" data-mode="recovery">${t.rebounds}</button>
      <button type="button" data-mode="watch">${t.watch}</button>
      <select aria-label="${t.archive}" data-visit>
        ${recentVisits.map(date => `<option value="${date}">${date === liveDate && liveNames.size ? t.live : date}</option>`).join("")}
      </select>
      <input type="search" aria-label="${t.search}" placeholder="${t.search}">
      <select aria-label="${t.sort}" data-sort>
        <option value="volume">${t.volume}</option><option value="yield">${t.yield}</option><option value="price">${t.value}</option>
      </select>
    </div>
    <section class="baro-desk" tabindex="-1"></section><div class="baro-results"></div>
    <details class="baro-method"><summary>${t.sample}</summary><p>${t.method}</p>
      <p>${data.backtest.signals ? `${data.backtest.hits}/${data.backtest.signals} ${t.hits}. ` : ""}${data.backtest.signals < 10 ? t.weak : ""}</p>
      <a href="https://wiki.warframe.com/w/Baro_Ki%27Teer" target="_blank" rel="noopener noreferrer">Warframe Wiki</a> ·
      <a href="https://relics.run/history/" target="_blank" rel="noopener noreferrer">Warframe Market / Relics.run</a>
    </details>`;
  const selector = root.querySelector("[data-visit]");
  const input = root.querySelector("input");
  const sort = root.querySelector("[data-sort]");
  const result = root.querySelector(".baro-results");
  const desk = root.querySelector(".baro-desk");
  selector.value = recentVisits.includes(prefs.visit) ? prefs.visit : recentVisits[0];
  input.value = prefs.query;
  sort.value = prefs.sort;
  function render() {
    const query = input.value.trim().toLowerCase();
    const selected = selector.value;
    selector.hidden = prefs.mode !== "visit";
    root.querySelectorAll("[data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === prefs.mode)));
    const rows = data.rows.filter(row => {
      if (![row.name, row.ru].some(name => name?.toLowerCase().includes(query))) return false;
      if (prefs.mode === "watch") return watch.has(key(row));
      if (prefs.mode === "recovery") return row.recoverySamples > 0;
      if (prefs.mode === "signals") return !stale && row.now && (row.repeatedDrop || Math.abs(row.change ?? 0) >= 10);
      if (selected === liveDate && liveNames.size) return liveNames.has(normalized(row.name));
      return row.visits.includes(selected);
    }).map(row => {
      const offer = selected === liveDate && liveNames.get(normalized(row.name));
      const ducats = Number(offer?.ducats);
      const credits = Number(offer?.credits);
      return ducats > 0 && Number.isFinite(credits) ? { ...row, liveCost: { ducats, credits } } : row;
    });
    function score(row) {
      if (sort.value === "yield") return row.rank > 0 ? -1 : (row.now?.price || 0) / (row.liveCost?.ducats || row.ducats);
      if (sort.value === "price") return row.now?.price || 0;
      return row.now?.volume || 0;
    }
    rows.sort((a, b) => {
      if (prefs.mode === "recovery") {
        const recovered = b.recovery - a.recovery;
        if (recovered) return recovered;
      }
      return score(b) - score(a) || a.name.localeCompare(b.name);
    });
    const chartable = rows.filter(row => row.series.length);
    marketDesk(desk, chartable.find(row => key(row) === prefs.chart) || chartable[0], t, labels);
    result.innerHTML = rows.map(row => card(row, t, stale, liveNames, watch, labels)).join("") || `<p class="baro-muted">${t.empty}</p>`;
  }
  root.onclick = event => {
    const mode = event.target.closest("[data-mode]")?.dataset.mode;
    if (mode) { prefs.mode = mode; render(); return; }
    const chartKey = event.target.closest("[data-chart-key]")?.dataset.chartKey;
    if (chartKey) {
      prefs.chart = chartKey;
      marketDesk(desk, data.rows.find(row => key(row) === chartKey), t, labels);
      desk.focus();
      return;
    }
    const follow = event.target.closest("[data-watch]");
    if (!follow) return;
    const id = follow.dataset.watch;
    const enabled = !watch.delete(id);
    if (enabled) watch.add(id);
    void saveBaroWatch(watch);
    if (!enabled && prefs.mode === "watch") { render(); return; }
    follow.setAttribute("aria-pressed", String(enabled));
    follow.textContent = enabled ? `★ ${t.remove}` : `☆ ${t.add}`;
  };
  input.oninput = () => { prefs.query = input.value; render(); };
  selector.onchange = () => { prefs.visit = selector.value; render(); };
  sort.onchange = () => { prefs.sort = sort.value; render(); };
  render();
}
