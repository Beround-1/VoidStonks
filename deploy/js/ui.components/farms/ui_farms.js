import { state } from "../../state.js";
import { TEXTS } from "../../config.js";
import { GOALS_TEXTS } from "../../assets/goals_texts.js";
import { exposeGlobals } from "../../utils/global_registry.js";
import { renderBountiesTab, stopBountyTimers } from "./ui_bounties.js";
import { renderTradersTab, stopTradersTimers } from "./ui_traders.js";
import { renderInvasionsBanner } from "./ui_invasions.js";
import { farmMarketText, renderFarmMarket } from "./ui_farm_market.js";
import { endgameLabel, renderEndgame } from "./ui_endgame.js";
import {
  renderLichWeaponsTab,
  getFarmsSubview,
  setFarmsSubview,
  stopRotationTimers,
} from "../market/ui_lich_weapons.js";

export function renderFarmsTab() {
  const view = getFarmsSubview();
  const t = TEXTS[state.currentLang];
  const gt = (GOALS_TEXTS[state.currentLang] || GOALS_TEXTS.en);

  const goalsPane = document.getElementById("goals-container");
  const bountiesPane = document.getElementById("bounties-list-container");
  const weaponsPane = document.getElementById("lich-weapons-container");
  goalsPane?.classList.toggle("hidden", view !== "goals");
  document.getElementById("farm-market-container")?.classList.toggle("hidden", view !== "market");
  document.getElementById("endgame-container")?.classList.toggle("hidden", view !== "endgame");
  bountiesPane?.classList.toggle("hidden", view !== "bounties");
  weaponsPane?.classList.toggle("hidden", view !== "weapons");
  document.getElementById("traders-container")?.classList.toggle("hidden", view !== "traders");

  document.querySelectorAll(".farms-sub-btn").forEach((btn) => {
    const active = btn.dataset.subview === view;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
    const sub = btn.dataset.subview;
    const label = sub === "goals" ? gt.tab : sub === "market" ? farmMarketText().tab : sub === "endgame" ? endgameLabel()
      : sub === "weapons" ? t.lichWeapons.tab : sub === "traders" ? t.traders.tab : t.farmsBountiesTab;
    const span = btn.querySelector(".farms-sub-label");
    if (span) span.textContent = label;
  });

  renderInvasionsBanner();

  if (view === "goals") {
    stopBountyTimers();
    stopRotationTimers();
    stopTradersTimers();
    globalThis.renderGoalsTab?.();
  } else if (view === "market") {
    stopFarmsTimers();
    renderFarmMarket();
  } else if (view === "endgame") {
    stopFarmsTimers();
    renderEndgame();
  } else if (view === "weapons") {
    stopBountyTimers();
    stopTradersTimers();
    globalThis.stopGoalsTimers?.();
    renderLichWeaponsTab();
  } else if (view === "traders") {
    stopBountyTimers();
    stopRotationTimers();
    globalThis.stopGoalsTimers?.();
    renderTradersTab();
  } else {
    stopRotationTimers();
    stopTradersTimers();
    globalThis.stopGoalsTimers?.();
    renderBountiesTab();
  }
}

export function stopFarmsTimers() {
  stopBountyTimers();
  stopRotationTimers();
  stopTradersTimers();
  globalThis.stopGoalsTimers?.();
}

export function switchFarmsSubview(view) {
  if (getFarmsSubview() === view) return;
  setFarmsSubview(view);
  renderFarmsTab();
}

exposeGlobals({ switchFarmsSubview }, "ui.components/farms/ui_farms.js");
