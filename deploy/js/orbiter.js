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
const tile = (label, title, detail, url) =>
  '<a class="tile" href="' +
  esc(url) +
  '"><small>' +
  esc(label) +
  "</small><strong>" +
  esc(title) +
  "</strong><small>" +
  esc(detail) +
  "</small></a>";
function ends(expiry) {
  const deadline = Date.parse(expiry);
  if (!Number.isFinite(deadline)) return "";
  const minutes = Math.ceil((deadline - Date.now()) / 60000);
  if (minutes <= 0) return "Завершилось";
  if (minutes < 60) return "Через " + minutes + " мин.";
  if (minutes < 1440) return "Через " + Math.ceil(minutes / 60) + " ч.";
  return "До " + time.format(deadline);
}
async function update() {
  const status = document.querySelector("#data-status");
  try {
    const response = await fetch("/intel-feed.json", { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error(String(response.status));
    const feed = await response.json();
    const world = feed.world?.data || {};
    const active = (world.rotations || []).filter(
      (row) => row.title && (!row.expiry || Date.parse(row.expiry) > Date.now()),
    );
    const fissures = (world.fissures || []).filter((row) => Date.parse(row.expiry) > Date.now());
    const baro = world.baro;
    const arriving = Date.parse(baro?.activation) > Date.now();
    const tiles = [
      ...fissures
        .slice(0, 2)
        .map((row) =>
          tile(
            "Разрыв · " + row.tier + (row.steel ? " · СП" : ""),
            row.node,
            [row.type, ends(row.expiry)].filter(Boolean).join(" · "),
            "intel.html#calendar",
          ),
        ),
      ...active.map((row) => tile(row.label, row.title, ends(row.expiry), "/#bounties/endgame")),
    ];
    if (baro?.location)
      tiles.push(
        tile(
          arriving ? "Следующий визит Баро" : "Баро Ки’Тиир",
          baro.location,
          ends(arriving ? baro.activation : baro.expiry),
          "/#bounties/traders",
        ),
      );
    document.querySelector("#operations-grid").innerHTML =
      tiles.join("") || "<p>Сейчас нет доступной сводки миссий.</p>";
    status.textContent = feed.world?.at
      ? "Игровые данные · " + time.format(feed.world.at)
      : "Игровые данные недоступны";
    const history = feed.history?.data;
    if (history) {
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
