import { escapeHTML } from "./utils/escape_html.js";
import { marketStats, damage } from "./utils/intel_math.js";
import { loadBaroMarket } from "./services/farms/baro_market.service.js";
const $ = (s) => document.querySelector(s),
  filters = $("#filters"),
  view = $("#view");
const e = (x) => escapeHTML(String(x ?? "")),
  n = (x) => (Number.isFinite(x) ? x.toLocaleString("ru", { maximumFractionDigits: 2 }) : "—");
const dt = (x) => (x ? new Date(x).toLocaleString("ru", { dateStyle: "short", timeStyle: "short" }) : "—");
const signed = (x) =>
  x == null ? "—" : '<span class="' + (x >= 0 ? "up" : "down") + '">' + (x > 0 ? "+" : "") + n(x) + "%</span>";
const href = (url, title) =>
  /^https:\/\//.test(url)
    ? '<a target="_blank" rel="noopener noreferrer" href="' + e(url) + '">' + e(title) + " ↗</a>"
    : e(title);
const select = (id, labels, title) =>
  '<select aria-label="' +
  title +
  '" id="' +
  id +
  '">' +
  labels.map((s, i) => '<option value="' + i + '">' + e(s) + "</option>").join("") +
  "</select>";
const val = (id) => +$("#" + id).value;
const metrics = (entries) =>
  '<div class="metrics">' +
  entries.map(([k, v]) => "<div><small>" + k + "</small><strong>" + v + "</strong></div>").join("") +
  "</div>";
const table = (heads, body) =>
  '<div class="tablewrap"><table><thead><tr>' +
  heads
    .split("|")
    .map((x) => "<th>" + x + "</th>")
    .join("") +
  "</tr></thead><tbody>" +
  body +
  "</tbody></table></div>";
const tr = (cells) => "<tr>" + cells.map((x) => "<td>" + x + "</td>").join("") + "</tr>";
const id = (r) => r.slug + ":" + (r.rank ?? "");
const name = (r) =>
  (r.ru || r.name) + (r.slug.endsWith("_set") ? " · набор" : "") + (r.rank != null ? " · R" + r.rank : "");
const link = (r) => href("https://warframe.market/ru/items/" + encodeURIComponent(r.slug), name(r));
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k)) || {};
  } catch {
    return {};
  }
};
const watch = read("gs-intel-v1"),
  stock = read("voidStonks_save").primeInventory || {};
const star = (r) =>
  '<button aria-label="Следить за ценой" data-star="' +
  e(id(r)) +
  '" aria-pressed="' +
  !!watch[id(r)] +
  '">' +
  (watch[id(r)] ? "★" : "☆") +
  "</button> ";
let f,
  rows,
  byId,
  builds,
  world,
  render,
  limit = 50,
  baro = [],
  catalog = [],
  page;
const search = '<input type="search" id="q" placeholder="Название на русском или английском" aria-label="Поиск">';
const empty = "<article>Нет совпадений. Попробуй изменить фильтры.</article>";
function prepare() {
  world = f.world?.data || {};
  builds = (f.builds?.data || []).map((b) => ({
    ...b,
    mentions: b.mentions.filter(
      (x) =>
        (x.includes("_") ||
          /^(serration|equilibrium|overextended|adaptation|intensify|stormbringer|spectrosiphon|fulmination|constitution|handspring|continuity|streamline|frostbite|vitality|convulsion|hellfire)$/.test(
            x,
          )) &&
        !b.mentions.some((y) => y.endsWith("_" + x)),
    ),
  }));
  const risk = new Map(baro.map((x) => [id(x), x]));
  const weapons = new Set(catalog.filter((x) => x.weapon).map((x) => x.name + " Set"));
  rows = f.history.data.rows.map((r) => {
    const book = f.books?.data[id(r)],
      live = Date.now() - book?.at < 900000 ? book : null;
    const stats = marketStats(r.series, f.history.data.coverage);
    return {
      ...r,
      ...stats,
      book: live,
      risk: risk.get(id(r)),
      weapon: weapons.has(r.name) || r.category === "weapon",
      spread: live?.ask && live.bid ? live.ask - live.bid : null,
      discount: live?.ask && stats.price ? 100 * (1 - live.ask / stats.price) : null,
      scarce: live?.prior ? 100 * (1 - live.sellers / live.prior) : null,
      refs: r.rank === 0 ? builds.filter((b) => b.mentions.includes(r.slug)) : [],
    };
  });
  byId = new Map(rows.map((r) => [id(r), r]));
}
function sets(query) {
  const names = new Map(rows.map((r) => [r.name, r]));
  const deals = [];
  for (const item of catalog) {
    const set = names.get(item.name + " Set");
    if (!set?.price || !matches(set, query)) continue;
    const parts = item.components
      .filter((c) => c.name !== "Orokin Cell")
      .map((c) => {
        const key = item.name + " " + c.name;
        const r = names.get(key) || names.get(key + " Blueprint");
        return { r, q: c.itemCount || 1, owned: +(stock[r?.name] || stock[key] || 0) };
      });
    if (!parts.length || parts.some((p) => !p.r?.price)) continue;
    const cost = parts.reduce((s, p) => s + p.r.price * p.q, 0);
    const left = parts.reduce((s, p) => s + p.r.price * Math.max(0, p.q - p.owned), 0);
    deals.push({ set, cost, left, diff: set.price - cost, parts });
  }
  view.innerHTML =
    "<p>Полная стоимость по дневным медианам. Докупка учитывает сохранённый инвентарь этого браузера. В расчёт входят только наборы с ценами всех частей.</p>" +
    (deals.length
      ? table(
          "Набор|Части, пл.|Набор, пл.|Разница|Докупить, пл.",
          deals
            .sort((a, b) => b.diff - a.diff)
            .map((d) =>
              tr([
                star(d.set) +
                  link(d.set) +
                  "<details><summary>Состав</summary>" +
                  d.parts
                    .map((p) => link(p.r) + " · " + n(p.owned) + " / " + n(p.q) + " · " + n(p.r.price) + " пл.")
                    .join("<br>") +
                  "</details>",
                n(d.cost),
                n(d.set.price),
                "<strong>" + n(d.diff) + "</strong>",
                n(d.left),
              ]),
            )
            .join(""),
        )
      : empty);
}
const matches = (r, q) => (r.name + " " + name(r) + " " + r.slug).toLowerCase().includes(q);
function drawPriceChart(canvas, series) {
  const points = series.slice(0, 30).reverse();
  const values = points.filter(Boolean).map((point) => point[0]);
  if (values.length < 2) {
    canvas.hidden = true;
    return;
  }
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const min = Math.min(...values);
  const span = Math.max(1, Math.max(...values) - min);
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue("--gs-accent").trim();
  ctx.strokeStyle = css.getPropertyValue("--gs-border").trim();
  for (const y of [12, height / 2, height - 12]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  let previous = false;
  points.forEach((point, index) => {
    if (!point) {
      previous = false;
      return;
    }
    const x = 2 + (index * (width - 4)) / (points.length - 1);
    const y = height - 12 - ((point[0] - min) * (height - 24)) / span;
    if (previous) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    previous = true;
  });
  ctx.stroke();
}

function market() {
  filters.innerHTML =
    search +
    select("cat", ["Все предметы", "Оружие", "Моды", "Мистификаторы", "Наборы"], "Категория") +
    select(
      "sort",
      [
        "Продажи за сутки",
        "Продажи за 7 дней",
        "Дороже всего",
        "Всплеск продаж",
        "Резкое падение",
        "Рост цены за неделю",
        "Спред",
        "Ниже медианы",
        "Уход продавцов",
        "Риск Баро",
        "Моды из билдов",
        "Сборка наборов",
      ],
      "Сортировка",
    ) +
    '<label>Мин. продаж за сутки <input id="min" type="number" min="0" value="5" style="width:75px"></label>';
  render = () => {
    const q = $("#q").value.trim().toLowerCase(),
      sort = val("sort"),
      cat = val("cat");
    for (const s of ["cat", "min"]) $("#" + s).disabled = sort === 11;
    if (sort === 11) return sets(q);
    const key = ["volume", "week", "price", "surge", "day", "seven", "spread", "discount", "scarce", "day", "growth"][
      sort
    ];
    const list = rows
      .filter(
        (r) =>
          r.volume >= val("min") &&
          matches(r, q) &&
          [true, r.weapon, r.category === "mod", r.category === "arcane", r.slug.endsWith("_set")][cat] &&
          r[key] != null &&
          [
            true,
            true,
            true,
            r.surge > 1,
            r.day < 0,
            r.seven > 0,
            true,
            r.discount > 0,
            r.scarce > 0,
            r.risk?.repeatedDrop,
            r.refs.length,
          ][sort],
      )
      .sort((a, b) => (b[key] - a[key]) * ([4, 9].includes(sort) ? -1 : 1));
    const top = list[0];
    if (!top) {
      view.innerHTML = empty;
      return;
    }
    view.innerHTML =
      '<article><div class="line"><h2>' +
      link(top) +
      "</h2><small>" +
      n(list.length) +
      " позиций</small></div>" +
      metrics([
        ["Медиана, пл.", n(top.price)],
        ["За сутки", signed(top.day)],
        ["Объём к среднему за 7 дней", n(top.surge) + "×"],
        ["Продажи за неделю к прошлой", signed(top.growth)],
      ]) +
      '<canvas id="market-chart" aria-label="Дневная медиана цены за доступные даты" role="img"></canvas>' +
      '<small>Заявки PC с кроссплеем, онлайн, по одной штуке. Только часть рынка, срок действия 15 минут. Спред — разница цен продавца и покупателя. Риск Баро основан на прошлых визитах. <a href="#calendar">История Баро</a></small></article>' +
      '<div class="market-results">' +
      table(
        "Предмет|Продано 1 / 7 д.|Цена, пл.|1 д.|7 д.|30 д.|Покупка / продажа|Спред|Продавцы",
        list
          .slice(0, limit)
          .map((r) => {
            const b = r.book;
            const note = [
              null,
              null,
              null,
              n(r.surge) + "×",
              null,
              null,
              null,
              "Скидка " + n(r.discount) + "%",
              "Ушло " + n(r.scarce) + "% за час",
              "Падения " + r.risk?.drops + " / " + r.risk?.editions.length,
              "Гайдов " + r.refs.length + " · объём 7 д. " + signed(r.growth),
            ][sort];
            return tr([
              star(r) +
                link(r) +
                "<small>" +
                e(r.name) +
                "</small>" +
                (note ? "<strong>" + note + "</strong>" : "") +
                (r.refs.length
                  ? "<details><summary>Билды</summary>" +
                    r.refs.map((x) => href(x.url, x.item)).join("<br>") +
                    "</details>"
                  : ""),
              n(r.volume) + " / " + n(r.week),
              n(r.price),
              signed(r.day),
              signed(r.seven),
              signed(r.month),
              b ? n(b.bid) + " / " + n(b.ask) + "<small>" + dt(b.at) + "</small>" : "—",
              n(r.spread),
              n(b?.sellers),
            ]);
          })
          .join(""),
      ) +
      "</div>" +
      (list.length > limit ? '<button id="more">Ещё 50</button>' : "");
    const canvas = view.querySelector("#market-chart");
    if (canvas) drawPriceChart(canvas, top.series);
  };
}
const elements = {
  viral: "Вирус",
  heat: "Огонь",
  corrosive: "Коррозия",
  magnetic: "Магнит",
  toxin: "Токсин",
  radiation: "Радиация",
  electricity: "Электричество",
  cold: "Холод",
  gas: "Газ",
  blast: "Взрыв",
  slash: "Разрез",
};
function meta() {
  filters.innerHTML =
    search +
    select("order", ["По рейтингу", "Свежие обновления", "Рост спроса на моды", "Меньше форм"], "Рейтинг") +
    select("mode", ["Любой режим", "Стальной путь", "До капа", "Инкарнон", "До двух форм"], "Режим") +
    select("element", ["Все типы", ...Object.values(elements)], "Тип урона");
  render = () => {
    const q = $("#q").value.toLowerCase();
    const list = builds
      .map((b) => {
        const mods = b.mentions.map((s) => byId.get(s + ":0")).filter(Boolean);
        const growth = Math.max(-Infinity, ...mods.map((r) => r.growth ?? -Infinity));
        return { ...b, mods, growth };
      })
      .filter(
        (b) =>
          [
            true,
            /steel path|\bsp\b/i.test(b.title),
            /level cap|9999/i.test(b.title),
            /incarnon/i.test(b.title),
            b.forms <= 2,
          ][val("mode")] &&
          (!val("element") || b.elements.includes(Object.keys(elements)[val("element") - 1])) &&
          [b.item, b.title, b.author, ...b.mods.map(name), ...b.mentions.map((s) => s.replaceAll("_", " "))]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort(
        (a, b) =>
          [b.score - a.score, Date.parse(b.updated) - Date.parse(a.updated), b.growth - a.growth, a.forms - b.forms][
            val("order")
          ],
      );
    const counts = new Map();
    for (const b of list)
      for (const k of [...b.elements.map((x) => elements[x]), ...b.mods.map(name)])
        counts.set(k, (counts.get(k) || 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8);
    view.innerHTML =
      "<article><details><summary>Что упоминают авторы · " +
      list.length +
      " гайдов</summary>" +
      top.map(([k, v]) => e(k) + " <strong>" + v + "</strong>").join("　") +
      '<p class="muted">Разовый срез Overframe. Упоминания включают альтернативы. Режим определяется по заголовку. Рост спроса — максимальное изменение недельных продаж среди упомянутых модов R0. Дата правки не гарантирует совместимость с патчем.</p><a href="#meta">Сочетания и советы на русском</a> · <a href="#calendar">Новости обновлений</a></details></article>' +
      (f.videos?.data?.length
        ? "<details><summary>Видео · просмотры на " +
          dt(f.videos.at) +
          "</summary>" +
          [...f.videos.data]
            .sort((a, b) => b.views - a.views)
            .map(
              (v) =>
                "<p>" + href("https://youtu.be/" + encodeURIComponent(v.id), v.title) + " · " + n(v.views) + "</p>",
            )
            .join("") +
          "</details>"
        : "") +
      '<div class="grid">' +
      (list
        .map(
          (b) =>
            '<article><div class="line"><strong>▲ ' +
            n(b.score) +
            " · " +
            n(b.forms) +
            " форм</strong><small>" +
            dt(b.updated) +
            (Date.now() - Date.parse(b.updated) > 90 * 86400000 ? " · старше 90 дней" : "") +
            "</small></div><h3>" +
            href(b.url, b.title) +
            "</h3><p>" +
            e(b.author) +
            " · " +
            e(b.item) +
            "</p><p>" +
            b.elements.map((x) => elements[x]).join(" · ") +
            "</p>" +
            (b.mods.length
              ? "<details><summary>Цены R0 и продажи за неделю · " +
                b.mods.length +
                "</summary>" +
                b.mods
                  .sort((a, b) => (b.growth ?? -Infinity) - (a.growth ?? -Infinity))
                  .map((r) => "<p>" + star(r) + link(r) + " · " + n(r.price) + " пл. · " + signed(r.growth) + "</p>")
                  .join("") +
                "</details>"
              : "") +
            "<p>" +
            href(
              "https://www.youtube.com/results?search_query=" +
                encodeURIComponent("warframe " + b.item + " build steel path"),
              "Видео по сборке",
            ) +
            "</p></article>",
        )
        .join("") || empty) +
      "</div>";
  };
}
function lab() {
  const guns = f.weapons?.data || [];
  if (!guns.length) {
    render = () => (view.textContent = "Параметры оружия пока недоступны");
    return;
  }
  filters.innerHTML =
    '<article style="width:100%"><div class="fields"><label>Винтовка' +
    select(
      "gun",
      guns.map((g) => g.name),
      "Винтовка",
    ) +
    "</label><label>Уязвимость" +
    select("faction", ["Нейтральная", "Гринир", "Корпус"], "Фракция") +
    "</label>" +
    [
      ["hp", "Здоровье на нужном уровне", 100000, 1],
      ["armor", "Остаточная броня", 1000, 0],
      ["buff", "Бонус к базовому урону, %", 0, 0],
      ["head", "Множитель попадания", 1, 1],
    ]
      .map(
        ([k, title, value, min]) =>
          "<label>" + title + '<input type="number" id="' + k + '" min="' + min + '" value="' + value + '"></label>',
      )
      .join("") +
    "<label>Два мода по 90%" +
    select("element", ["Без пары", "Вирус", "Коррозия", "Магнит"], "Элементы") +
    "</label></div>" +
    Object.entries({
      serration: "Зазубрины",
      split: "Раздельный патронник",
      point: "Точечный удар",
      vital: "Чувство уязвимости",
      speed: "Скоростной курок",
      heat: "Адское пламя",
      sp: "Стальной путь · HP ×2,5",
    })
      .map(
        ([k, v]) =>
          '<label><input type="checkbox" id="' + k + '" ' + (k === "sp" ? "" : "checked") + ">" + v + "</label>",
      )
      .join(" ") +
    "</article>";
  $("#element").value = "1";
  render = () => {
    const gun = guns[val("gun")],
      m = Object.fromEntries([...filters.querySelectorAll("[type=checkbox]")].map((el) => [el.id, el.checked]));
    const t = {
      sp: m.sp,
      element: val("element"),
      faction: val("faction"),
      armor: Math.max(0, val("armor")),
      hp: Math.max(1, val("hp")),
      buff: Math.max(0, val("buff")),
      head: Math.max(1, val("head")),
    };
    const d = damage(gun, m, t);
    const compare = guns.map((g) => ({ g, ...damage(g, m, t) })).sort((a, b) => a.time - b.time || b.dps - a.dps);
    view.innerHTML =
      "<article><h2>" +
      e(gun.name) +
      " · № " +
      (compare.findIndex((r) => r.g === gun) + 1) +
      " из " +
      guns.length +
      "</h2>" +
      metrics([
        ["Урон за выстрел", n(d.hit)],
        ["Шанс крита", n(d.crit * 100) + "%"],
        ["Урон/с с перезарядкой", n(d.dps)],
        ["Выстрелов", n(d.shots)],
        ["Время до убийства", n(d.time) + " с"],
      ]) +
      "<small>Модель прямого урона по здоровью. Введи HP цели для нужного уровня до бонуса Стального пути. Броня даёт множитель 300 / (300 + броня). Крит и мультивыстрел усреднены. Первый выстрел в 0 с. Без статусов, щитов, зарядки, особых режимов и отдельных зон взрыва. Полный урон WFCD считается одним попаданием.</small></article>" +
      "<h2>Та же сборка против той же цели</h2>" +
      table(
        "Винтовка|Урон/с|Выстрелы|Время, с",
        compare
          .slice(0, 12)
          .map((r) =>
            tr([
              '<button data-gun="' + guns.indexOf(r.g) + '">' + e(r.g.name) + "</button>",
              n(r.dps),
              n(r.shots),
              n(r.time),
            ]),
          )
          .join(""),
      );
  };
}
function calendar() {
  const b = world.baro || {},
    p = world.prime || {},
    s = world.steel || {};
  const active = (x) => Date.parse(x.expiry) > Date.now();
  const remaining = (time) => {
    const hours = Math.ceil((Date.parse(time) - Date.now()) / 3600000);
    if (!(hours > 0)) return "";
    return hours >= 24
      ? " · через " + Math.floor(hours / 24) + " д. " + (hours % 24) + " ч."
      : " · через " + hours + " ч.";
  };
  const card = (title, time, body) =>
    "<article><h2>" + title + "</h2><strong>" + dt(time) + remaining(time) + "</strong><p>" + body + "</p></article>";
  filters.innerHTML = select("path", ["Все разрывы", "Стальной путь"], "Сложность");
  render = () =>
    (view.innerHTML =
      '<div class="grid">' +
      card(
        "Баро Ки’Тиир",
        Date.parse(b.activation) > Date.now() ? b.activation : b.expiry,
        e(b.location) +
          " · " +
          ((b.inventory || []).map((x) => e(x.item)).join(", ") || "Ассортимент не объявлен") +
          '<br><a href="#calendar">История и риск падения</a>',
      ) +
      card("Тешин · до", s.expiry, e(s.currentReward?.name) + " · " + n(s.currentReward?.cost) + " эссенций") +
      card(
        "Возрождение Прайм · до",
        p.expiry,
        (p.items || [])
          .filter((x) => !/^Last Chance|^M P V/.test(x))
          .map(e)
          .join(" · "),
      ) +
      (world.events || [])
        .filter(active)
        .map((x) => card(e(x.name), x.expiry, ""))
        .join("") +
      "</div><article><h2>Цепь · Стальной путь</h2>" +
      e(world.circuit?.join(" · ")) +
      "</article><h2>Открытые разрывы</h2>" +
      table(
        "Узел|Эра|Миссия|До",
        (world.fissures || [])
          .filter((x) => active(x) && (!val("path") || x.steel))
          .sort((a, b) => Date.parse(a.expiry) - Date.parse(b.expiry))
          .map((x) => tr([e(x.node), e(x.tier), e(x.type) + (x.steel ? " · СП" : ""), dt(x.expiry)]))
          .join(""),
      ) +
      "<article><h2>Новости игры</h2>" +
      (world.news || []).map((x) => "<p>" + dt(x.date) + " · " + href(x.url, x.title) + "</p>").join("") +
      "</article>");
}
function save() {
  localStorage.setItem("gs-intel-v1", JSON.stringify(watch));
}
function signals() {
  return rows
    .filter((r) => watch[id(r)])
    .map((r) => {
      const threshold = watch[id(r)],
        price = r.book?.ask ?? r.price;
      const reasons = [
        price && threshold.low && price <= threshold.low ? "Цена ≤ " + threshold.low : null,
        price && threshold.high && price >= threshold.high ? "Цена ≥ " + threshold.high : null,
        Math.abs(r.day) >= 10 ? "За сутки " + n(r.day) + "%" : null,
        r.risk?.repeatedDrop ? "Риск Баро" : null,
        r.refs.length && r.growth >= 50 ? "Рост спроса на мод из гайда" : null,
      ].filter(Boolean);
      return { r, price, reasons };
    });
}
function notify() {
  if (globalThis.Notification?.permission !== "granted" || !read("gs-alerts").on) return;
  for (const { r, reasons } of signals()) {
    const key = "seen:" + id(r),
      body = reasons.join(" · ");
    if (body && localStorage.getItem(key) !== body) {
      try {
        new Notification(name(r), { body, tag: id(r) });
      } catch {
        continue;
      }
    }
    localStorage.setItem(key, body);
  }
}
function watching() {
  filters.innerHTML = '<button id="alerts">Включить уведомления</button><span id="permission"></span>';
  $("#alerts").onclick = async () => {
    const on = read("gs-alerts").on;
    const enabled = !on && globalThis.Notification && (await Notification.requestPermission()) === "granted";
    localStorage.setItem("gs-alerts", JSON.stringify({ on: !!enabled }));
    $("#permission").textContent = on ? "Выключены" : enabled ? "Включены" : "Недоступны в браузере";
    render();
    notify();
  };
  render = () => {
    $("#alerts").textContent = read("gs-alerts").on ? "Отключить уведомления" : "Включить уведомления";
    view.innerHTML =
      '<p><a class="intel-action" href="#market">Добавить предмет с биржи →</a></p>' +
      "<p>Добавь предмет звёздочкой на бирже. Укажи нижнюю или верхнюю границу в платине. Сравниваем с лучшей продажей, при отсутствии заявок — с последней дневной медианой. Проверка каждые 5 минут, пока эта страница открыта.</p>" +
      signals()
        .map(
          ({ r, price, reasons }) =>
            "<article>" +
            star(r) +
            link(r) +
            " · " +
            n(price) +
            " пл. · " +
            (r.book?.ask ? "продажа" : "медиана") +
            "<p><strong>" +
            reasons.join(" · ") +
            "</strong></p>" +
            ["low", "high"]
              .map(
                (k, i) =>
                  "<label>" +
                  (i ? " Выше " : " Ниже ") +
                  '<input style="width:110px" type="number" min="0" data-key="' +
                  e(id(r)) +
                  '" data-limit="' +
                  k +
                  '" value="' +
                  e(watch[id(r)][k]) +
                  '"></label>',
              )
              .join("") +
            "</article>",
        )
        .join("");
  };
}
const pages = { market, meta, lab, calendar, watch: watching };
function stamp() {
  const dates = {
    market: "Сделки по " + f.history.data.latest + " UTC · заявки проверены " + dt(f.books?.at),
    lab: "Данные WFCD · " + dt(f.weapons?.at),
    meta: "Overframe · " + dt(f.builds?.at) + " · рынок по " + f.history.data.latest,
    calendar: "Обновлено " + dt(f.world?.at) + " · время местное",
    watch: "Заявки проверены " + dt(f.books?.at),
  };
  $("#stamp").textContent = dates[page];
}
function route() {
  if (!f) return;
  const [tab, search] = location.hash.slice(1).split("?");
  page = Object.hasOwn(pages, tab) ? tab : "market";
  $("#lab-result").replaceChildren();
  document.body.dataset.page = page;
  for (const a of document.querySelectorAll("nav a")) {
    a.removeAttribute("aria-current");
    if (a.hash === "#" + page) {
      a.setAttribute("aria-current", "page");
      $("h1").textContent = a.textContent;
    }
  }
  limit = 50;
  stamp();
  pages[page]();
  if (page === "market") {
    const params = new URLSearchParams(search);
    if (["5", "11"].includes(params.get("sort"))) $("#sort").value = params.get("sort");
    $("#q").value = params.get("q") || "";
  }
  if (page === "lab") {
    const renderLab = render;
    render = () => {
      renderLab();
      const result = view.querySelector("article");
      if (result) $("#lab-result").replaceChildren(result);
    };
  }
  render();
  window.scrollTo(0, 0);
}
filters.oninput = () => {
  limit = 50;
  render();
};
view.onchange = ({ target: t }) => {
  if (t.dataset.limit) {
    watch[t.dataset.key][t.dataset.limit] = Math.max(0, +t.value) || null;
    save();
    render();
    notify();
  }
};
view.onclick = (event) => {
  const t = event.target.closest("button");
  if (!t) return;
  if (t.dataset.star) {
    const k = t.dataset.star;
    if (watch[k]) delete watch[k];
    else watch[k] = {};
    save();
    if (page !== "watch") {
      t.setAttribute("aria-pressed", String(!!watch[k]));
      t.textContent = watch[k] ? "★" : "☆";
      return;
    }
  } else if (t.id === "more") limit += 50;
  else if (t.dataset.gun) {
    $("#gun").value = t.dataset.gun;
    window.scrollTo(0, 0);
  }
  render();
};
window.addEventListener("hashchange", route);
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
async function refresh() {
  try {
    const data = await get("/intel-feed.json");
    if (!data.history?.data?.rows) throw new Error("history");
    f = data;
    prepare();
    if (!page) route();
    else if (!view.contains(document.activeElement) && !view.querySelector("details[open]")) {
      stamp();
      render();
    }
    notify();
  } catch (error) {
    console.warn(error);
    $("#stamp").textContent = "Не удалось обновить данные. Повторная проверка через 5 минут.";
  }
}
Promise.all([
  loadBaroMarket().catch(() => null),
  ...["entities", "weapons"].map((k) => get("assets/json/cleaned_" + k + ".json").catch(() => [])),
]).then(([risk, frames, guns]) => {
  baro = risk?.rows || [];
  catalog = [...frames, ...guns.map((g) => ({ ...g, weapon: true }))];
  if (f) {
    prepare();
    render();
  }
});
refresh();
setInterval(refresh, 300000);
