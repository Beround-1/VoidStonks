import { state, saveAppState } from "../../state.js";
import { TEXTS, VANIA_NAMES } from "../../config.js";
import { fetchActiveBounties } from "../../services/farms/bounties.service.js";
import { escapeHTML } from "../ui_components.js";
import { exposeGlobals } from "../../utils/global_registry.js";
import { farmLinkHtml } from "../../utils/farm_links.js";
import {
  getViewPrefs,
  saveViewPrefs,
  getOptimalOverrides,
  optimalKey,
  isEffectiveOptimal,
  toggleOptimalOverride,
} from "../../services/farms/farms_prefs.service.js";
import { serverNow, isClockSynced } from "../../services/server_clock.service.js";
import {
  getAlarmPrefs,
  evaluateAlarms,
  startAlarmWatcher,
} from "../../services/farms/alerts.service.js";
import {
  BOUNTY_FACTION_CONFIG,
  isBountyAlarmPanelOpen,
  bountyFactionName,
  bountyChallengeLabel,
  translateBountyMode,
  formatBountyTitle,
  renderBountyAlarmPanel,
  handleBountyAlarmHits,
  bindBountyAlarmPanel,
} from "./ui_bounties_alarms.js";

let bountyInterval = null;
// module level on purpose: as a local it reset on every render and the retry looped every ~5 s
let rotationReloadAt = 0;
let renderToken = 0;

const TIER_COLORS = {
  NARMER: "#ffaa00",
  CODA: "#ff4d4d",
  6: "#ff4d4d",
  5: "#ffcc00",
};

const getTexts = () => TEXTS[state.currentLang];

function formatTechType(m, t) {
  const raw = m.factionKey === "The Hex"
    ? (VANIA_NAMES[m.technicalType] || m.technicalType)
    : m.technicalType;
  return translateBountyMode(raw, t);
}

function getTierColor(tier) {
  return TIER_COLORS[tier] ?? (tier >= 3 ? "#00ccff" : "#888");
}

function getLevelDisplay(m, t) {
  const bl = t?.bountyLabels || {};
  const lvl = bl.lvl || "Lvl";
  if (m.isDual) {
    return `
      <div class="bounty-levels">
        <span class="bounty-lvl">${escapeHTML(lvl)} ${m.level}<b class="bounty-standing">+${m.standing}</b></span>
        <span class="bounty-lvl-sep">|</span>
        <span class="bounty-lvl is-sp">SP ${m.levelSP}<b class="bounty-standing">+${m.standingSP}</b></span>
      </div>`;
  }
  const tag = m.isSP ? (bl.steelPath || "STEEL PATH") : (bl.normalPath || "NORMAL PATH");
  return `
      <div class="bounty-levels">
        <span class="bounty-lvl ${m.isSP ? "is-sp" : ""}">${escapeHTML(tag)} · ${escapeHTML(lvl)} ${m.level}<b class="bounty-standing">+${m.standing}</b></span>
      </div>`;
}

function getRewardsContent(m, t) {
  if (!m.detailedRewards) {
    const rewardListHtml = m.rewards.map((r) => `<li class="drop-item">${farmLinkHtml(r)}</li>`).join("");
    return `<ul class="drop-list">${rewardListHtml}</ul>`;
  }
  const stageLbl = t?.bountyLabels?.stage || "STAGE";
  return m.detailedRewards.map((stage) => {
    const rows = stage.drops.map((d) => {
      const ayaClass = d.name.includes("Aya") ? "drop-aya" : "";
      return `<div class="drop-row"><span class="drop-name ${ayaClass}">${farmLinkHtml(d.name)}</span><span class="drop-chance">${d.chance.toFixed(2)}%</span></div>`;
    }).join("");
    return `<div class="stage-container"><div class="stage-header">${escapeHTML(stageLbl)} ${stage.stage}</div><div class="stage-content">${rows}</div></div>`;
  }).join("");
}

function getTierBadgeHtml(m, tierColor, t) {
  if (m.hideTier) return "";
  const tierLabel = m.tier;
  const special = m.tier === 6 || m.tier === "NARMER";
  const tierLbl = t?.bountyLabels?.tier || "TIER";
  const label = typeof tierLabel === "string" ? tierLabel : `${tierLbl} ${tierLabel}`;
  return `<span class="tier-badge ${special ? "relic-special" : ""}" style="--tier-color:${tierColor};">${escapeHTML(label)}</span>`;
}

function getBountyMissionHtml(m, index, key, color, isOpt, t) {
  const uniqueId = `drops-${key}-${index}`.replaceAll(/\s+/g, "");
  const tierColor = getTierColor(m.tier);
  const levelDisplay = getLevelDisplay(m, t);
  const rewardsContent = getRewardsContent(m, t);
  const tierBadgeHtml = getTierBadgeHtml(m, tierColor, t);
  const spClass = m.isSP || m.isDual ? "is-sp" : "";
  const optimalClass = isOpt ? "optimal-farm" : "";
  const starTip = isOpt ? t.optimalPicker.unmarkTip : t.optimalPicker.markTip;
  const starHtml = `
      <button type="button" class="optimal-star ${isOpt ? "on" : ""}"
        data-optkey="${escapeHTML(optimalKey(m))}" data-opt="${isOpt ? "1" : "0"}"
        title="${escapeHTML(starTip)}" aria-label="${escapeHTML(starTip)}">${isOpt ? "★" : "☆"}</button>`;
  const conditionHtml = m.condition
    ? `<div class="bounty-condition"><span class="bounty-condition-tag">${escapeHTML(t.lblChallenge || "CHALLENGE")}</span>${escapeHTML(bountyChallengeLabel(m.condition, t))}</div>`
    : "";
  const techType = formatTechType(m, t);
  const bountyTitle = formatBountyTitle(m, t);

  return `
    <div class="bounty-wrapper ${spClass} ${optimalClass}">
        <div class="bounty-header-row">
            <div class="bounty-info">
               <div class="bounty-type">
                  <span class="bounty-tech">${escapeHTML(techType)}</span>
                  ${tierBadgeHtml}
                  <span class="bounty-name">${escapeHTML(bountyTitle)}</span>
                </div>
                ${levelDisplay}
                ${conditionHtml}
            </div>
            <div class="bounty-side-actions">
                ${starHtml}
                <button type="button" class="bounty-rewards-btn" style="--reward-color:${color};" aria-expanded="false" onclick="globalThis.toggleBountyDrawer(this, '${uniqueId}')">
                    ${escapeHTML(t.lblViewRewards || "REWARDS")}
                </button>
            </div>
        </div>
        <div id="${uniqueId}" class="bounty-drops-drawer">${rewardsContent}</div>
    </div>`;
}

const TAU_ZONES = ["casino", "docks", "junkyard"];

function tauChallengeText(raw, t) {
  let key = String(raw || "").replace(/^Tau/, "");
  for (const cut of ["Easy", "VeryHard", "Hard", "Challenge"]) {
    const i = key.indexOf(cut);
    if (i > 0) {
      key = key.slice(0, i);
      break;
    }
  }
  return t?.tauChallenges?.[key] || key.replaceAll(/([a-z])([A-Z])/g, "$1 $2");
}

function getTauRowHtml(b, t) {
  const unconfirmed = b.tier == null;
  const tierHtml = unconfirmed ? "" : getTierBadgeHtml({ tier: b.tier }, getTierColor(b.tier), t);
  const detailHtml = unconfirmed
    ? `<div class="alarm-future-note">${escapeHTML(t.tauChallengeUnconfirmed || "")}</div>`
    : `<div class="bounty-condition"><span class="bounty-condition-tag">${escapeHTML(t.lblChallenge || "CHALLENGE")}</span>${escapeHTML(tauChallengeText(b.challenge, t))}</div>`;
  return `
    <div class="bounty-wrapper">
        <div class="bounty-header-row">
            <div class="bounty-info">
                <div class="bounty-type">
                  <span class="bounty-tech">${escapeHTML(translateBountyMode(b.missionType, t))}</span>
                  ${tierHtml}
                </div>
                ${detailHtml}
            </div>
        </div>
    </div>`;
}

function getTauGroupHtml(fornax, isCollapsed, t) {
  const cfg = BOUNTY_FACTION_CONFIG.Tau;
  const zonesHtml = TAU_ZONES.map((zone) => {
    const rows = fornax.filter((b) => b.zone === zone);
    if (rows.length === 0) return "";
    return `<div class="stage-header">${escapeHTML(t.tauZones?.[zone] || zone)}</div>${rows.map((b) => getTauRowHtml(b, t)).join("")}`;
  }).join("");
  return `
        <div class="faction-group ${isCollapsed ? "collapsed" : ""}" data-faction="Tau">
            <div class="faction-header faction-header-btn" style="border-left-color: ${cfg.color};" role="button" tabindex="0">
                <span class="faction-name" style="color: ${cfg.color};">${escapeHTML(bountyFactionName("Tau", t))}
                  <span class="faction-count">${fornax.length}</span>
                </span>
                <span class="faction-header-right">
                  <span id="timer-Tau" class="faction-timer">--:--:--</span>
                  <span class="arrow-icon">▼</span>
                </span>
            </div>
            <div class="faction-body">${zonesHtml}</div>
        </div>`;
}

export function toggleBountyDrawer(btn, drawerId) {
  const drawer = document.getElementById(drawerId);
  if (!drawer) return;
  const open = drawer.classList.toggle("open");
  btn.classList.toggle("open", open);
  btn.setAttribute("aria-expanded", String(open));
}

function buildHeaderHtml(t) {
  const alarmPrefs = getAlarmPrefs();
  const nBounty = alarmPrefs.rules.filter((r) => (r.kind || "bounty") === "bounty").length;
  const alarmActive = alarmPrefs.enabled && nBounty > 0;
  const alarmOpen = isBountyAlarmPanelOpen();

  return `
      <div class="farms-header">
          <div class="farms-title">
            <span id="lbl-fast-farms-title">${escapeHTML(t.lblFastFarms || "Active Farms")}</span>
            <span class="info-icon" id="bounties-guide-icon" tabindex="0" data-tooltip="${escapeHTML(t.fastFarmGuide || "")}">ℹ️</span>
          </div>
          <div class="farms-actions">
              <div class="farm-segment" role="group">
                <button type="button" class="farm-seg-btn ${state.showAllFarms ? "" : "active"}"
                  data-showall="0" aria-pressed="${state.showAllFarms ? "false" : "true"}">
                  ${escapeHTML(t.lblOptimalOnly || "Optimal")}
                </button>
                <button type="button" class="farm-seg-btn ${state.showAllFarms ? "active" : ""}"
                  data-showall="1" aria-pressed="${state.showAllFarms ? "true" : "false"}">
                  ${escapeHTML(t.lblShowAll || "All")}
                </button>
              </div>
              <button type="button" id="farm-alarms-btn" class="farm-action-btn ${alarmActive ? "active-filter" : ""}"
                aria-expanded="${alarmOpen ? "true" : "false"}" title="${escapeHTML(t.farmAlarms.toggle)}">
                <span class="farm-btn-label">${escapeHTML(t.farmAlarms.toggle)}</span>
                <span class="alarm-count">${nBounty > 0 ? nBounty : ""}</span>
              </button>
          </div>
      </div>
      <div id="farm-alarm-panel" class="farm-alarm-panel ${alarmOpen ? "" : "collapsed"}">
          ${renderBountyAlarmPanel(t)}
      </div>
  `;
}

function buildChipbarHtml(groups, viewPrefs, t) {
  const chips = Object.keys(groups).map((key) => {
    const cfg = BOUNTY_FACTION_CONFIG[key] || { name: key, color: "#fff" };
    const hidden = viewPrefs.hiddenFactions.includes(key);
    return `
        <button type="button" class="farm-chip ${hidden ? "off" : ""}" data-faction="${escapeHTML(key)}" style="--chip-color:${cfg.color};">
            ${escapeHTML(bountyFactionName(key, t))} <span class="chip-count">${groups[key].length}</span>
        </button>`;
  }).join("");
  return chips ? `<div class="farm-chipbar">${chips}</div>` : "";
}

export function stopBountyTimers() {
  if (bountyInterval) clearInterval(bountyInterval);
  bountyInterval = null;
}

export async function renderBountiesTab(force = false) {
  const container = document.getElementById("bounties-list-container");
  if (!container) return;

  const myTurn = ++renderToken;
  stopBountyTimers();

  const t = TEXTS[state.currentLang];
  const headerHTML = buildHeaderHtml(t);

  container.innerHTML = `
      ${headerHTML}
      <div class="farm-loading">
         <div class="spinner"></div>
         <div>${escapeHTML(t.loadingWorldstate || "Loading Worldstate...")}</div>
      </div>`;
  bindBountyAlarmPanel(container, t, getTexts);

  let allBounties;
  try {
    allBounties = await fetchActiveBounties(force);
  } catch (err) {
    if (myTurn !== renderToken) return;
    container.innerHTML = `${headerHTML}
      <div class="no-fissures-msg state-error">
        <span class="warning-icon">⚠</span>
        <div>
          <strong>${escapeHTML(t.msgBountiesError)}</strong>
        </div>
        <button type="button" class="state-retry">${escapeHTML(t.btnRetry)}</button>
      </div>`;
    bindBountyAlarmPanel(container, t, getTexts);
    bindHeaderButtons(container);
    container.querySelector(".state-retry")?.addEventListener("click", () => renderBountiesTab(true));
    return;
  }
  if (myTurn !== renderToken) return;

  const onAlarmHits = (hits) => handleBountyAlarmHits(hits, getTexts);
  onAlarmHits(evaluateAlarms("bounty", allBounties));
  if (getAlarmPrefs().enabled) startAlarmWatcher(fetchActiveBounties, onAlarmHits);

  const optOverrides = getOptimalOverrides();
  const tauFornax = allBounties.find((b) => b.fornax);
  const visibleBounties = state.showAllFarms
    ? allBounties.filter((b) => !b.fornax)
    : allBounties.filter((b) => isEffectiveOptimal(b, optOverrides));

  if (!visibleBounties || visibleBounties.length === 0) {
    const emptyPickerHtml = !state.showAllFarms && allBounties.length > 0
      ? `
          <div class="optimal-empty">
            <div class="optimal-empty-title">${escapeHTML(t.optimalPicker.emptyTitle)}</div>
            <div class="optimal-empty-desc">${escapeHTML(t.optimalPicker.emptyDesc)}</div>
            <button type="button" class="dashed-btn optimal-empty-btn" id="farm-goto-all">${escapeHTML(t.optimalPicker.btnShowAll)}</button>
          </div>`
      : `
          <div class="no-fissures-msg">
            <span class="warning-icon">ℹ</span>
            <div>
              <strong>${escapeHTML(state.showAllFarms ? (t.msgNoBountiesAllTitle || t.msgNoBountiesTitle) : (t.msgNoBountiesTitle || "No optimal missions active."))}</strong><br>
              <small>${escapeHTML(t.msgNoBountiesEmpty)}</small>
            </div>
          </div>`;

    container.innerHTML = `${headerHTML}${emptyPickerHtml}`;
    bindBountyAlarmPanel(container, t, getTexts);
    bindHeaderButtons(container);
    container.querySelector("#farm-goto-all")?.addEventListener("click", () => {
      state.showAllFarms = true;
      saveAppState();
      renderBountiesTab();
    });
    return;
  }

  const viewPrefs = getViewPrefs();

  const groups = {};
  visibleBounties.forEach((b) => {
    if (!groups[b.factionKey]) groups[b.factionKey] = [];
    groups[b.factionKey].push(b);
  });

  const expiryTimes = [];
  let html = headerHTML + buildChipbarHtml(groups, viewPrefs, t);

  for (const [key, missions] of Object.entries(groups)) {
    if (viewPrefs.hiddenFactions.includes(key)) continue;
    const config = BOUNTY_FACTION_CONFIG[key] || { name: key, color: "#fff" };
    missions.sort((a, b) => {
      if (b.standing !== a.standing) return b.standing - a.standing;
      if (typeof b.tier === "number" && typeof a.tier === "number")
        return b.tier - a.tier;
      return 0;
    });

    const expiryId = `timer-${key.replaceAll(/\s+/g, "")}`;
    if (missions[0]?.expiry) {
      expiryTimes.push({ id: expiryId, at: new Date(missions[0].expiry).getTime() });
    }

    const isCollapsed = viewPrefs.collapsed.includes(key);
    const topStanding = missions[0]?.standing || 0;

    html += `
        <div class="faction-group ${isCollapsed ? "collapsed" : ""}" data-faction="${escapeHTML(key)}">
            <div class="faction-header faction-header-btn" style="border-left-color: ${config.color};" role="button" tabindex="0">
                <span class="faction-name" style="color: ${config.color};">${escapeHTML(bountyFactionName(key, t))}
                  <span class="faction-count">${missions.length}</span>
                  <span class="faction-top-standing">+${topStanding}</span>
                </span>
                <span class="faction-header-right">
                  <span id="${expiryId}" class="faction-timer">--:--:--</span>
                  <span class="arrow-icon">▼</span>
                </span>
            </div>
            <div class="faction-body">`;

    if (key === "Ostrons") {
      html += `
        <div class="farm-tip">
          <strong class="farm-tip-title">${escapeHTML(t.ayaStrategyTitle || "AYA STRATEGY (TEAM)")}</strong>
          <span>${escapeHTML(t.ayaStrategyBody || "")}</span>
        </div>`;
    }
    missions.forEach((m, index) => {
      html += getBountyMissionHtml(m, index, key, config.color, isEffectiveOptimal(m, optOverrides), t);
    });
    html += `</div></div>`;
  }

  if (!groups.Tau && !viewPrefs.hiddenFactions.includes("Tau") && tauFornax?.fornax.length) {
    expiryTimes.push({ id: "timer-Tau", at: new Date(tauFornax.expiry).getTime() });
    html += getTauGroupHtml(tauFornax.fornax, viewPrefs.collapsed.includes("Tau"), t);
  } else if (!groups.Tau && !viewPrefs.hiddenFactions.includes("Tau")) {
    const tauConfig = BOUNTY_FACTION_CONFIG.Tau;
    html += `
        <div class="faction-group" data-faction="Tau">
            <div class="faction-header" style="border-left-color: ${tauConfig.color};">
                <span class="faction-name" style="color: ${tauConfig.color};">${escapeHTML(bountyFactionName("Tau", t))}</span>
            </div>
            <div class="faction-body">
                <div class="farm-tip">${escapeHTML(t.bountiesTauPending || "")}</div>
            </div>
        </div>`;
  }

  container.innerHTML = html;
  bindBountyAlarmPanel(container, t, getTexts);
  bindHeaderButtons(container);

  container.querySelectorAll(".optimal-star").forEach((star) => {
    star.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleOptimalOverride(star.dataset.optkey, star.dataset.opt === "1");
      renderBountiesTab();
    });
  });

  container.querySelectorAll(".farm-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const key = chip.dataset.faction;
      const prefs = getViewPrefs();
      const idx = prefs.hiddenFactions.indexOf(key);
      if (idx === -1) prefs.hiddenFactions.push(key);
      else prefs.hiddenFactions.splice(idx, 1);
      saveViewPrefs(prefs);
      renderBountiesTab();
    });
  });

  container.querySelectorAll(".faction-header-btn").forEach((header) => {
    const toggle = () => {
      const group = header.closest(".faction-group");
      const key = group?.dataset.faction;
      if (!group || !key) return;
      group.classList.toggle("collapsed");
      const prefs = getViewPrefs();
      const idx = prefs.collapsed.indexOf(key);
      if (group.classList.contains("collapsed") && idx === -1) prefs.collapsed.push(key);
      else if (!group.classList.contains("collapsed") && idx !== -1) prefs.collapsed.splice(idx, 1);
      saveViewPrefs(prefs);
    };
    header.addEventListener("click", toggle);
    header.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    });
  });

  // at zero it must refetch: 5 s margin waits for the worldstate to publish the new rotation
  const updateTimers = () => {
    const now = serverNow();
    let anyExpired = false;

    const margin = isClockSynced() ? 0 : 5 * 60 * 1000;

    expiryTimes.forEach((item) => {
      const el = document.getElementById(item.id);
      if (!el) return;
      const diff = item.at - now;
      if (diff <= -margin) {
        anyExpired = true;
        el.textContent = t.lblRotating || "ROTATING...";
        el.classList.add("expired");
        return;
      }
      const safe = Math.max(0, diff);
      const h = Math.floor(safe / (1000 * 60 * 60));
      const m = Math.floor((safe % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((safe % (1000 * 60)) / 1000);
      el.classList.remove("expired");
      el.classList.toggle("urgent", diff < 3600000);
      el.textContent = `${t.lblEndsIn || "Ends:"} ${h}h ${m}m ${s}s`;
    });

    if (!anyExpired) return;
    const ts = Date.now();
    if (ts < rotationReloadAt) return;
    rotationReloadAt = ts + 30000;
    setTimeout(() => {
      if (myTurn !== renderToken) return;
      if (state.activeTab === "bounties") renderBountiesTab(true);
    }, 5000);
  };

  updateTimers();
  bountyInterval = setInterval(updateTimers, 1000);
}

function bindHeaderButtons(container) {
  container.querySelectorAll(".farm-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.showall === "1";
      if (next === state.showAllFarms) return;
      state.showAllFarms = next;
      saveAppState();
      renderBountiesTab();
    });
  });
}

exposeGlobals({
  toggleFarmsFilter: () => {
    state.showAllFarms = !state.showAllFarms;
    saveAppState();
    renderBountiesTab();
  },
  toggleBountyDrawer,
}, "ui.components/farms/ui_bounties.js");

setTimeout(() => {
  const prefs = getAlarmPrefs();
  if (prefs.enabled && prefs.rules.length > 0) {
    startAlarmWatcher(fetchActiveBounties, (hits) => handleBountyAlarmHits(hits, getTexts));
  }
}, 8000);
