import { intelSummary } from "../../services/farms/briefing.service.js";
import { state } from "../../state.js";
import { escapeHTML } from "../../utils/escape_html.js";
import { ClipboardService } from "../../services/clipboard.service.js";
import { loadEndgameMarket } from "../../services/farms/farm_market.service.js";
import { fetchAllFissures } from "../../services/farms/fissures.service.js";
import { briefingPastRuns, briefingPlan, briefingWeeklies } from "../../services/farms/briefing.service.js";
import { openEndgameBuilds } from "./ui_endgame.js";

const local = {
  ru: {
    tab: "Операции", title: "Куда идти сейчас?", lead: "Выбери цель на вечер. Сверим рынок, разрывы и твои запасы.",
    platinum: "Заработать платину", weekly: "Закрыть недельки", collection: "Добить набор",
    time: "Время на игру", setup: "На сбор отряда", min: "мин", mission: "Миссия", stock: "В инвентаре",
    rounds: "Открытий", worth: "Оценка наград", best: "Самый дорогой дроп", p: "пл.",
    noMission: "Свежий разрыв не найден · расчёт по ориентиру", needsRelic: "Сначала добудь реликвию",
    noRoute: "Для этого времени пока нет подходящего маршрута. Добавь реликвии или открой полный список.",
    copy: "Скопировать сообщение в набор", copied: "Скопировано", queued: "Скопируется при возврате фокуса",
    relic: "Открыть реликвию", market: "Рынок ↗", refresh: "Обновить расчёт", loading: "Сверяем данные…",
    routeNote: "Оценка по историческим ценам для одинаковых реликвий в отряде. Время продажи и добычи реликвий не учтено.",
    weeklyTitle: "Реши, какие недельки стоят времени", reset: "Следующий недельный сброс",
    activity: "Модификаторы и награды", rotation: "Расписание арбитражей", rewards: "Подобрать сборку",
    arch: "Глубинная и Временная Архимедея", archTip: "Проверь ограничения и выдаваемый комплект перед входом.",
    circuit: "Стальной Путь · Цепь", circuitTip: "Проверь, есть ли в недельном выборе нужный адаптер Инкарнон.",
    arbitration: "Арбитражи", arbitrationTip: "Сверь карту и рейтинг от сообщества, прежде чем собирать отряд.",
    setNote: "Цены по сделкам за 7 дней. Преимущество набора — его цена за вычетом недостающих и уже имеющихся деталей.",
    noSets: "Добавь прайм-детали в инвентарь. Здесь появятся готовые наборы и те, которым не хватает одной позиции.",
    full: "Набор", complete: "Все детали собраны", missing: "Не хватает", buy: "Докупить", sell: "Продажа своих деталей",
    advantage: "Разница", inventory: "Открыть прайм-инвентарь", builds: "Мета и сборки", buildsTip: "Стальной путь, Каскад и Tau. Моды, условия и ссылки на разборы.",
    trends: "Всплески спроса", trendNote: "Последние полные сутки к среднему за предыдущие шесть дней.",
    diary: "Твои забеги", diaryNote: "Оценка наград в платине за час и лучший раунд по сохранённым забегам.",
    noRuns: "После записанных забегов здесь появится личная статистика. Подробности доступны в маршрутах фарма.",
    farm: "Все маршруты", runs: "забегов", round: "раунд", median: "Данные сделок",
  },
  en: {
    tab: "Operations", title: "Where should I go now?", lead: "Pick a goal. Check the market, fissures and your inventory.",
    platinum: "Earn platinum", weekly: "Do the weeklies", collection: "Finish a set",
    time: "Play time", setup: "Squad setup", min: "min", mission: "Mission", stock: "In inventory",
    rounds: "Opens", worth: "Estimated rewards", best: "Highest-value drop", p: "Pt",
    noMission: "No fresh fissure found · estimated run time", needsRelic: "Get the relic first",
    noRoute: "No route fits yet. Add relics or open the full route list.",
    copy: "Copy recruiting message", copied: "Copied", queued: "Will copy when the tab regains focus",
    relic: "Open relic", market: "Market ↗", refresh: "Recalculate", loading: "Checking data…",
    routeNote: "Historical reward estimate for a same-relic squad. Excludes relic acquisition and sale time.",
    weeklyTitle: "Pick the weeklies worth your time", reset: "Next weekly reset",
    activity: "Modifiers and rewards", rotation: "Arbitration schedule", rewards: "Find a build",
    arch: "Deep and Temporal Archimedea", archTip: "Check restrictions and the offered loadout before joining.",
    circuit: "Steel Path Circuit", circuitTip: "Check this week’s Incarnon adapter choices.",
    arbitration: "Arbitrations", arbitrationTip: "Check the map and its community rating before forming a squad.",
    setNote: "Seven-day market prices. Set advantage subtracts both missing and owned components from the set value.",
    noSets: "Add Prime parts to your inventory to find complete sets and sets one component away.",
    full: "Set", complete: "All components owned", missing: "Missing", buy: "Cost to finish", sell: "Owned parts value",
    advantage: "Difference", inventory: "Open Prime inventory", builds: "Meta and builds", buildsTip: "Steel Path, Cascade and Tau builds with mod choices and source links.",
    trends: "Demand spikes", trendNote: "Latest complete day compared with the previous six days’ daily average.",
    diary: "Your runs", diaryNote: "Estimated reward platinum per hour and best round from recorded runs.",
    noRuns: "Recorded runs will populate personal stats. Find more details in the farm routes.",
    farm: "All farm routes", runs: "runs", round: "round", median: "Trades through",
  },
};

let goal = "platinum";
let time = 40;
let setup = 5;
let revision = 0;
const plans = ["platinum", "weekly", "collection"];
const t = () => local[state.currentLang] || local.en;
const safe = escapeHTML;

export function briefingTabLabel() {
  return t().tab;
}

function marketLink(row, label = row.nameRu && state.currentLang === "ru" ? row.nameRu : row.name) {
  const locale = ["ru", "es"].includes(state.currentLang) ? `${state.currentLang}/` : "";
  return `<a href="https://warframe.market/${locale}items/${encodeURIComponent(row.slug)}" target="_blank" rel="noopener noreferrer">${safe(label)} ↗</a>`;
}

function external(url, label) {
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
}

function weekly(t, lang, data) {
  const now = new Date();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (8 - now.getUTCDay()) % 7));
  if (reset <= now) reset.setUTCDate(reset.getUTCDate() + 7);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(reset);
  const names = lang === "ru" ? ["Глубинная Архимедея", "Временная Архимедея"] : ["Deep Archimedea", "Temporal Archimedea"];
  const arch = data?.archimedeas.map(event => {
    const index = event.typeKey?.replace(/[^A-Z]/g, "").endsWith("HEX") ? 1 : 0;
    const missions = (event.missions || []).map(mission => safe(mission.missionType)).join(" → ");
    return `<p><strong>${names[index]}</strong><br>${missions}</p>`;
  }).join("");
  const incarnons = data?.incarnons.map(safe).join(" · ");
  return `<h3>${t.weeklyTitle}</h3><p>${t.reset} · ${date}</p><div class="brief-list">
    <article><h4>${t.arch}</h4>${arch || `<p>${t.archTip}</p>`}${external("https://www.warframelive.com/", t.activity)}</article>
    <article><h4>${t.circuit}</h4><p>${incarnons || t.circuitTip}</p>${external("https://www.warframelive.com/", t.activity)}</article>
    <article><h4>${t.arbitration}</h4><p>${t.arbitrationTip}</p>${external("https://browse.wf/arbys", t.rotation)}</article></div>
    ${arch || incarnons ? `<p class="brief-note">${external("https://docs.warframestat.us/", "WarframeStat.us")}</p>` : ""}`;
}

function routeCard(route, t, number) {
  if (!route) return `<h3>${t.platinum}</h3><p>${t.noRoute}</p><a href="#bounties/market">${t.farm}</a>`;
  const name = safe(route.relic);
  const low = !route.owned ? `<span class="brief-warn">${t.needsRelic}</span>` : "";
  const mission = route.mission ? `${t.mission} · ${safe(route.mission.node || route.mission.type)}` : t.noMission;
  return `<h3>${name} ${low}</h3><p>${mission} · ${number.format(route.run)} ${t.min}</p>
    <dl class="brief-metrics">
      <div><dt>${t.stock}</dt><dd>${number.format(route.owned)}</dd></div>
      <div><dt>${t.rounds}</dt><dd>${number.format(route.rounds)}</dd></div>
      <div><dt>${t.worth}</dt><dd>≈${number.format(route.total)} ${t.p}</dd></div>
    </dl><p>${t.best} · ${marketLink(route.top)}</p>
    <div class="brief-actions"><a href="#relic/${encodeURIComponent(route.relic)}">${t.relic}</a>
    <button type="button" data-brief-copy>${t.copy}</button></div><p class="brief-note">${t.routeNote}</p>`;
}

function collection(sets, t, number) {
  return `<h3>${t.collection}</h3><div class="brief-actions"><button type="button" data-brief-inventory>${t.inventory}</button>
    <button type="button" data-brief-refresh>${t.refresh}</button></div>
    ${sets.length ? `<p class="brief-note">${t.setNote}</p><div class="brief-list">${sets.map(set => `<article>
      <h4>${marketLink(set.full)}</h4>
      <p>${set.missing.length ? `${t.missing} · ${set.missing.map(part => `${part.count} × ${marketLink(part.row)}`).join(", ")}` : t.complete}</p>
      <dl class="brief-metrics">
      <div><dt>${t.full}</dt><dd>${number.format(set.full.week[1])} ${t.p}</dd></div>
      <div><dt>${t.buy}</dt><dd>${number.format(set.missingCost)} ${t.p}</dd></div>
      <div><dt>${t.sell}</dt><dd>${number.format(set.held)} ${t.p}</dd></div>
      <div><dt>${t.advantage}</dt><dd>${set.advantage > 0 ? "+" : ""}${number.format(set.advantage)} ${t.p}</dd></div>
      </dl></article>`).join("")}</div>` : `<p>${t.noSets}</p>`}`;
}

export async function renderBriefing() {
  const pane = document.getElementById("mode-briefing");
  if (!pane) return;
  const id = ++revision;
  const labels = t();
  const lang = state.currentLang || "en";
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const bridge = {
    ru: ["Куда летим сегодня?", "Выбрать маршрут", "Цели фарма", "Стальной путь", "Баро и рынок"],
    en: ["Where are we headed?", "Choose a route", "Farm goals", "Steel Path", "Baro Market"],
    es: ["¿Adónde vamos hoy?", "Elegir ruta", "Objetivos", "Camino de Acero", "Baro y mercado"],
  }[lang] || ["Where are we headed?", "Choose a route", "Farm goals", "Steel Path", "Baro Market"];
  pane.innerHTML = `<header class="guarded-bridge" data-bridge-plan="${goal}">
      <picture class="bridge-world">
        <source media="(max-width: 700px)" srcset="assets/guarded-bridge-mobile.webp" />
        <img src="assets/guarded-bridge.webp" alt="" fetchpriority="high" />
      </picture>
      <div class="bridge-route" aria-hidden="true"><span></span></div>
      <div class="bridge-copy"><p>Imperium of Voids</p><h2>${bridge[0]}</h2><p>${labels.lead}</p>
        <button type="button" data-bridge-route>${bridge[1]} <span aria-hidden="true">›</span></button></div>
    </header>
    <section class="brief-live" aria-label="Сводка" data-brief-live>
      <a href="intel.html#market"><small>Что фармить сегодня</small><strong>Спрос на прайм-детали</strong><span>Смотреть объём продаж →</span></a>
      <a href="intel.html#market?sort=5"><small>Что выросло в цене</small><strong>Движение рынка</strong><span>Смотреть динамику →</span></a>
      <a href="intel.html#calendar"><small>Что скоро сменится</small><strong>Баро и ротации</strong><span>Открыть календарь →</span></a>
    </section>
    <nav class="bridge-sections" aria-label="${labels.tab}">
      <a href="#bounties/goals">${bridge[2]}</a><a href="#bounties/endgame">${bridge[3]}</a>
      <a href="#bounties/traders">${bridge[4]}</a>
    </nav>
    <dialog class="route-picker" aria-labelledby="route-title">
      <form method="dialog"><button aria-label="Закрыть" class="route-close">×</button></form>
      <h3 id="route-title">${bridge[1]}</h3>
      ${plans.map(key => `<button type="button" data-pick="${key}">${labels[key]} <span>›</span></button>`).join("")}
    </dialog>
    <div class="brief-goals">${plans.map(key => `<button type="button" data-brief-goal="${key}" aria-pressed="${goal === key}">${labels[key]}</button>`).join("")}</div>
    <div class="brief-layout"><div class="brief-panel">
      <div class="brief-controls" data-brief-controls>
        <label>${labels.time}<select data-brief-time>${[20, 40, 60, 90].map(value => `<option value="${value}">${value} ${labels.min}</option>`).join("")}</select></label>
        <label>${labels.setup}<select data-brief-setup>${[0, 5, 10, 15].map(value => `<option value="${value}">${value} ${labels.min}</option>`).join("")}</select></label>
      </div><div data-brief-result><p>${labels.loading}</p></div></div>
      <aside class="brief-side">
        <section class="brief-panel"><h3>${labels.trends}</h3><a href="intel.html#market" >Биржа ↗</a><p class="brief-note">${labels.trendNote}</p><div data-brief-moves></div></section>
        <section class="brief-panel"><h3>${labels.builds}</h3><p>${labels.buildsTip}</p><button type="button" data-brief-builds>${labels.rewards}</button></section>
      </aside>
    </div><section class="brief-panel brief-diary"><h3>${labels.diary}</h3><p>${labels.diaryNote}</p><div data-brief-runs></div>
    <a href="#relic">${labels.farm}</a></section>`;
  const cards = pane.querySelectorAll("[data-brief-live] a");
  if (lang === "ru") intelSummary().then(entries => entries.forEach((entry, index) => {
    if (!entry) return;
    cards[index].querySelector("strong").textContent = entry.title;
    cards[index].querySelector("span").textContent = entry.detail + " →";
  })).catch(() => {});
  else pane.querySelector("[data-brief-live]").hidden = true;
  const result = pane.querySelector("[data-brief-result]");
  const controls = pane.querySelector("[data-brief-controls]");
  const timeSelect = pane.querySelector("[data-brief-time]");
  const setupSelect = pane.querySelector("[data-brief-setup]");
  timeSelect.value = time;
  setupSelect.value = setup;
  controls.hidden = goal !== "platinum";
  const picker = pane.querySelector(".route-picker");
  pane.querySelector("[data-bridge-route]").onclick = () => picker.showModal();
  for (const option of picker.querySelectorAll("[data-pick]")) option.onclick = () => {
    picker.close();
    pane.querySelector('[data-brief-goal="' + option.dataset.pick + '"]').click();
    pane.querySelector(".brief-goals").scrollIntoView({ block: "start" });
  };
  pane.querySelector("[data-brief-builds]").onclick = openEndgameBuilds;
  for (const button of pane.querySelectorAll("[data-brief-goal]")) button.onclick = () => {
    goal = button.dataset.briefGoal;
    renderBriefing();
    pane.querySelector(`[data-brief-goal="${goal}"]`)?.focus();
  };
  if (goal === "weekly") {
    result.innerHTML = weekly(labels, lang);
    briefingWeeklies(lang).then(data => {
      if (id === revision) result.innerHTML = weekly(labels, lang, data);
    }).catch(() => {});
  }
  const [history, fissures, runs] = await Promise.all([
    loadEndgameMarket(), fetchAllFissures(), briefingPastRuns().catch(() => []),
  ]);
  if (id !== revision) return;
  function update() {
    const data = briefingPlan(history, fissures, { minutes: time, setup });
    if (goal === "platinum") {
      result.innerHTML = routeCard(data.route, labels, number);
      const copy = result.querySelector("[data-brief-copy]");
      if (copy && data.odds.squadSize === 1) copy.hidden = true;
      if (copy) copy.onclick = async () => {
        const outcome = await ClipboardService.copy(`H [${data.route.relic} Relic] ${data.odds.refinement} share 1/${data.odds.squadSize}`);
        copy.textContent = outcome === "queued" ? labels.queued : labels.copied;
      };
    } else if (goal === "collection") {
      result.innerHTML = collection(data.sets, labels, number);
      result.querySelector("[data-brief-inventory]").onclick = () => {
        globalThis.switchInvView?.("parts");
        globalThis.toggleInventoryPanel?.(true);
      };
      result.querySelector("[data-brief-refresh]").onclick = () => {
        update();
        result.querySelector("[data-brief-refresh]").focus();
      };
    }
    pane.querySelector("[data-brief-moves]").innerHTML = `${data.moves.map(({ row, ratio }) =>
      `<p>${marketLink(row)} <strong>×${number.format(ratio)}</strong></p>`).join("")}
      <a href="#bounties/endgame">${labels.market}</a>${history ? `<p class="brief-note">${labels.median} · ${safe(history.through)} UTC</p>` : ""}`;
  }
  timeSelect.onchange = () => { time = Number(timeSelect.value); update(); };
  setupSelect.onchange = () => { setup = Number(setupSelect.value); update(); };
  pane.querySelector("[data-brief-runs]").innerHTML = runs.length
    ? `<ul>${runs.map(run => `<li>${safe(run.mision)} · ≈${number.format(run.platH)} ${labels.p}/h · ${run.n} ${labels.runs}${run.recomendada ? ` · ${labels.round} ${run.recomendada}` : ""}</li>`).join("")}</ul>`
    : `<p class="brief-note">${labels.noRuns}</p>`;
  update();
}
