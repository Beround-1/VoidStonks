import { CHALLENGE_MAP, VANIA_NAMES } from "../../config.js";
import { fetchActiveBounties } from "../../services/farms/bounties.service.js";
import { escapeHTML, showToast } from "../ui_components.js";
import {
  getAlarmPrefs,
  saveAlarmPrefs,
  addAlarmRule,
  removeAlarmRule,
  restoreAlarmRule,
  notificationState,
  requestNotifyPermission,
  sendBrowserNotification,
  startAlarmWatcher,
  ruleChallenges,
  SPECIAL_TIER_VALUE,
} from "../../services/farms/alerts.service.js";

let alarmPanelOpen = false;

export const BOUNTY_FACTION_CONFIG = {
  "The Holdfasts": { name: "Zariman (Ten Zero)", color: "#d4af37" },
  Cavia: { name: "Sanctum Anatomica (Cavia)", color: "#a545e0" },
  "The Hex": { name: "Höllvania (1999)", color: "#42f56c" },
  Ostrons: { name: "Cetus (Aya Farm)", color: "#d6b07c" },
  "Solaris United": { name: "Fortuna (Solaris)", color: "#00e5ff" },
  Entrati: { name: "Necralisk (Entrati)", color: "#ffaa00" },
  Tau: { name: "Tau (Fornax)", color: "#9fb4ff" },
};

const ALARM_MISSION_TYPES = [
  "Exterminate",
  "Capture",
  "Defense",
  "Mobile Defense",
  "Survival",
  "Assassination",
  "Void Cascade",
  "Void Armageddon",
  "Void Flood",
  "Alchemy",
  "Mirror Defense",
];

const FACTION_ALARM_OPTIONS = {
  any: { types: ALARM_MISSION_TYPES, special: null },
  Ostrons: { types: ["Exterminate", "Capture", "Defense", "Mobile Defense"], special: "NARMER" },
  "Solaris United": { types: ["Exterminate", "Capture", "Defense", "Mobile Defense"], special: "NARMER" },
  Entrati: { types: ["Exterminate", "Capture", "Defense", "Mobile Defense"], special: false },
  "The Holdfasts": { types: ["Void Cascade", "Void Armageddon", "Void Flood", "Exterminate", "Mobile Defense"], special: false },
  Cavia: { types: ["Exterminate", "Survival", "Assassination", "Alchemy", "Mirror Defense"], special: false },
  "The Hex": { types: ["Exterminate", "Capture", "Defense", "Survival", "Assassination", "Alchemy", "Mobile Defense"], special: "CODA" },
};

const CHALLENGE_PREFIXES = {
  "The Holdfasts": ["Zariman"],
  Cavia: ["EntratiLab"],
  "The Hex": ["Vania", "LichVania"],
};

export function isBountyAlarmPanelOpen() {
  return alarmPanelOpen;
}

export function bountyFactionName(key, t) {
  return t?.bountyFactions?.[key] || BOUNTY_FACTION_CONFIG[key]?.name || key;
}

export function bountyChallengeLabel(label, t) {
  return t?.bountyChallenges?.[label] || label;
}

export function translateBountyMode(raw, t) {
  return t?.vaniaModes?.[raw] || t?.modes?.[String(raw || "").toLowerCase()] || raw;
}

export function formatBountyTitle(m, t) {
  const raw = String(m.type || "");
  const bl = t?.bountyLabels || {};
  if (/^coda bounty\s*\/\s*antivirus$/i.test(raw)) return bl.codaAntivirus || raw;
  if (/^capture antivirus$/i.test(raw)) return bl.captureAntivirus || raw;
  const allyMatch = /^(.+?)'s Bounty \((.+)\)$/.exec(raw);
  if (allyMatch) {
    const tpl = bl.allyBounty || "{ally}'s Bounty ({type})";
    return tpl.replace("{ally}", allyMatch[1]).replace("{type}", translateBountyMode(allyMatch[2], t));
  }
  const tierMatch = /^Bounty Tier (.+)$/.exec(raw);
  if (tierMatch) {
    const tpl = bl.bountyTier || "Bounty Tier {tier}";
    return tpl.replace("{tier}", tierMatch[1]);
  }
  const nodeMatch = /^(.+?) \((.+)\)$/.exec(raw);
  if (nodeMatch) {
    const translated = translateBountyMode(nodeMatch[1], t);
    if (translated !== nodeMatch[1]) return `${translated} (${nodeMatch[2]})`;
  }
  return translateBountyMode(raw, t);
}

function typeLabel(factionKey, type, t) {
  if (factionKey === "The Hex" && VANIA_NAMES[type]) return translateBountyMode(VANIA_NAMES[type], t);
  return t.modes?.[type.toLowerCase()] || type;
}

function buildTierOptionsHtml(factionKey, t, selected) {
  const opts = FACTION_ALARM_OPTIONS[factionKey] || FACTION_ALARM_OPTIONS.any;
  let html = [1, 2, 3, 4, 5].map(
    (n) => `<option value="${n}" ${n === (selected ?? 4) ? "selected" : ""}>T${n}+</option>`,
  ).join("");
  if (opts.special !== false) {
    const label = opts.special || t.farmAlarms.tierSpecial;
    html += `<option value="${SPECIAL_TIER_VALUE}" ${selected === SPECIAL_TIER_VALUE ? "selected" : ""}>${escapeHTML(label)}</option>`;
  }
  return html;
}

function buildTypeOptionsHtml(factionKey, t, selected) {
  const opts = FACTION_ALARM_OPTIONS[factionKey] || FACTION_ALARM_OPTIONS.any;
  return [`<option value="any">${escapeHTML(t.farmAlarms.anyType)}</option>`]
    .concat(opts.types.map((type) => {
      const label = typeLabel(factionKey, type, t);
      return `<option value="${escapeHTML(type)}" ${type === selected ? "selected" : ""}>${escapeHTML(label)}</option>`;
    })).join("");
}

function challengesForFaction(factionKey) {
  const entries = Object.entries(CHALLENGE_MAP);
  let filtered;
  if (factionKey === "any") {
    filtered = entries;
  } else {
    const prefixes = CHALLENGE_PREFIXES[factionKey];
    if (!prefixes) return [];
    filtered = entries.filter(([k]) => prefixes.some((p) => k.startsWith(p)));
  }
  return [...new Set(filtered.map(([, label]) => label.trim()))].sort();
}

function buildChallengeBoxHtml(factionKey, t, selected = []) {
  const labels = challengesForFaction(factionKey);
  if (labels.length === 0) return "";
  const checkboxes = labels.map((label) => `
      <label class="lfg-checkbox-wrapper">
          <input type="checkbox" class="farm-alarm-chal" value="${escapeHTML(label)}" ${selected.includes(label) ? "checked" : ""}>
          <span class="lfg-label">${escapeHTML(bountyChallengeLabel(label, t))}</span>
      </label>`).join("");
  return `
      <div class="alarm-challenge-title">${escapeHTML(t.farmAlarms.challenges)}</div>
      <div class="alarm-challenge-list">${checkboxes}</div>`;
}

function tierRuleLabel(minTier, t, factionKey) {
  if (minTier < SPECIAL_TIER_VALUE) return `T${minTier}+`;
  const special = FACTION_ALARM_OPTIONS[factionKey]?.special;
  return special || t.farmAlarms.tierSpecial;
}

export function renderBountyAlarmPanel(t) {
  const prefs = getAlarmPrefs();
  const notif = notificationState();

  let browserRow;
  if (notif === "granted") {
    browserRow = `<span class="alarm-notif-status ok">✓ ${escapeHTML(t.farmAlarms.browserOn)}</span>`;
  } else if (notif === "denied") {
    browserRow = `<span class="alarm-notif-status bad">${escapeHTML(t.farmAlarms.browserBlocked)}</span>`;
  } else if (notif === "unsupported") {
    browserRow = `<span class="alarm-notif-status bad">${escapeHTML(t.farmAlarms.browserUnsupported)}</span>`;
  } else {
    browserRow = `<button type="button" class="dashed-btn alarm-notif-btn" id="farm-alarm-notif-btn">${escapeHTML(t.farmAlarms.browserBtn)}</button>`;
  }

  const factionOptions = [`<option value="any">${escapeHTML(t.farmAlarms.anyFaction)}</option>`]
    .concat(Object.keys(BOUNTY_FACTION_CONFIG).map(
      (key) => `<option value="${escapeHTML(key)}">${escapeHTML(bountyFactionName(key, t))}</option>`,
    )).join("");

  const tierOptions = buildTierOptionsHtml("any", t);
  const typeOptions = buildTypeOptionsHtml("any", t);
  const challengeBox = buildChallengeBoxHtml("any", t);

  const bountyRules = prefs.rules.filter((r) => (r.kind || "bounty") === "bounty");
  const rulesHtml = bountyRules.length === 0
    ? `<div class="alarm-no-rules">${escapeHTML(t.farmAlarms.noRules)}</div>`
    : bountyRules.map((r) => {
      const facName = r.faction === "any"
        ? t.farmAlarms.anyFaction
        : bountyFactionName(r.faction, t);
      const color = BOUNTY_FACTION_CONFIG[r.faction]?.color || "#888";
      const ruleType = r.type || "any";
      const typeTxt = ruleType === "any"
        ? ""
        : ` · ${typeLabel(r.faction, ruleType, t)}`;
      const chals = ruleChallenges(r);
      let chalTxt = "";
      if (chals.length > 0) {
        const shown = chals.slice(0, 2).map((c) => bountyChallengeLabel(c, t)).join(", ");
        chalTxt = ` · ${shown}${chals.length > 2 ? ` +${chals.length - 2}` : ""}`;
      }
      return `
          <div class="alarm-rule" data-rule-id="${escapeHTML(r.id)}">
              <span class="alarm-rule-dot" style="background:${color};"></span>
              <span class="alarm-rule-desc">${escapeHTML(facName)} · ${escapeHTML(tierRuleLabel(r.minTier, t, r.faction))}${escapeHTML(typeTxt)}${escapeHTML(chalTxt)}</span>
              <button type="button" class="alarm-rule-del" title="${escapeHTML(t.farmAlarms.delete)}">×</button>
          </div>`;
    }).join("");

  return `
      <div class="alarm-panel-title">${escapeHTML(t.farmAlarms.title)}</div>
      <div class="alarm-toggles">
          <label class="lfg-checkbox-wrapper">
              <input type="checkbox" id="farm-alarm-enable" ${prefs.enabled ? "checked" : ""}>
              <span class="lfg-label">${escapeHTML(t.farmAlarms.enable)}</span>
          </label>
          <label class="lfg-checkbox-wrapper">
              <input type="checkbox" id="farm-alarm-sound" ${prefs.sound ? "checked" : ""}>
              <span class="lfg-label">${escapeHTML(t.farmAlarms.sound)}</span>
          </label>
          ${browserRow}
      </div>
      <div class="alarm-builder">
          <select id="farm-alarm-faction" class="alarm-select" aria-label="${escapeHTML(t.farmAlarms.faction)}">${factionOptions}</select>
          <select id="farm-alarm-tier" class="alarm-select" aria-label="${escapeHTML(t.farmAlarms.minTier)}">${tierOptions}</select>
          <select id="farm-alarm-type" class="alarm-select" aria-label="${escapeHTML(t.farmAlarms.missionType)}">${typeOptions}</select>
          <button type="button" class="dashed-btn alarm-add-btn" id="farm-alarm-add">+ ${escapeHTML(t.farmAlarms.addRule)}</button>
      </div>
      <div class="alarm-challenge-box" id="farm-alarm-challenge-box" ${challengeBox ? "" : 'style="display:none;"'}>
          ${challengeBox}
      </div>
      <div class="alarm-rules-list">${rulesHtml}</div>
      <div class="alarm-future-note">${escapeHTML(t.farmAlarms.futureNote)}</div>
  `;
}

export function handleBountyAlarmHits(hits, getTexts) {
  const t = getTexts();
  if (!hits || hits.length === 0) return;
  const lines = hits.slice(0, 4).map(({ item }) => {
    const facName = bountyFactionName(item.factionKey, t);
    const tierTxt = typeof item.tier === "string" ? item.tier : `T${item.tier}`;
    return `${facName}: ${formatBountyTitle(item, t)} (${tierTxt})`;
  });
  const more = hits.length > 4 ? ` +${hits.length - 4}` : "";
  const body = lines.join("\n") + more;
  sendBrowserNotification(`${t.farmAlarms.firedTitle}`, body);
  showToast(`<b>${escapeHTML(t.farmAlarms.firedTitle)}</b><br>${lines.map(escapeHTML).join("<br>")}${more}`, {
    tag: "farm-alarm",
    type: "success",
    duration: 30000,
    html: true,
  });
}

export function bindBountyAlarmPanel(container, t, getTexts) {
  const panel = container.querySelector("#farm-alarm-panel");
  if (!panel) return;

  const refreshPanel = () => {
    panel.innerHTML = renderBountyAlarmPanel(t);
    bindPanelControls();
    const btn = container.querySelector("#farm-alarms-btn");
    const prefs = getAlarmPrefs();
    const nBounty = prefs.rules.filter((r) => (r.kind || "bounty") === "bounty").length;
    if (btn) {
      btn.classList.toggle("active-filter", prefs.enabled && nBounty > 0);
      const count = btn.querySelector(".alarm-count");
      if (count) count.textContent = nBounty > 0 ? String(nBounty) : "";
    }
  };

  function bindPanelControls() {
    panel.querySelector("#farm-alarm-enable")?.addEventListener("change", (e) => {
      const prefs = getAlarmPrefs();
      prefs.enabled = e.target.checked;
      saveAlarmPrefs(prefs);
      if (prefs.enabled) startAlarmWatcher(fetchActiveBounties, (hits) => handleBountyAlarmHits(hits, getTexts));
      refreshPanel();
    });

    panel.querySelector("#farm-alarm-sound")?.addEventListener("change", (e) => {
      const prefs = getAlarmPrefs();
      prefs.sound = e.target.checked;
      saveAlarmPrefs(prefs);
    });

    panel.querySelector("#farm-alarm-notif-btn")?.addEventListener("click", async () => {
      await requestNotifyPermission();
      refreshPanel();
    });

    panel.querySelector("#farm-alarm-faction")?.addEventListener("change", (e) => {
      const facKey = e.target.value;
      const tierSel = panel.querySelector("#farm-alarm-tier");
      const typeSel = panel.querySelector("#farm-alarm-type");
      if (tierSel) {
        const prevTier = Number(tierSel.value) || 4;
        tierSel.innerHTML = buildTierOptionsHtml(facKey, t, prevTier);
      }
      if (typeSel) {
        const prevType = typeSel.value;
        typeSel.innerHTML = buildTypeOptionsHtml(facKey, t, prevType);
      }
      const chalBox = panel.querySelector("#farm-alarm-challenge-box");
      if (chalBox) {
        const prevChecked = Array.from(chalBox.querySelectorAll(".farm-alarm-chal:checked")).map((el) => el.value);
        const html = buildChallengeBoxHtml(facKey, t, prevChecked);
        chalBox.innerHTML = html;
        chalBox.style.display = html ? "" : "none";
      }
    });

    panel.querySelector("#farm-alarm-add")?.addEventListener("click", () => {
      const faction = panel.querySelector("#farm-alarm-faction")?.value || "any";
      const minTier = Number(panel.querySelector("#farm-alarm-tier")?.value) || 1;
      const type = panel.querySelector("#farm-alarm-type")?.value || "any";
      const chalBox = panel.querySelector("#farm-alarm-challenge-box");
      const challenges = chalBox && chalBox.style.display !== "none"
        ? Array.from(chalBox.querySelectorAll(".farm-alarm-chal:checked")).map((el) => el.value)
        : [];
      const added = addAlarmRule({ kind: "bounty", faction, minTier, type, challenges });
      if (!added) {
        showToast(t.farmAlarms.dupRule, { tag: "farm-alarm-dup", duration: 4000 });
        return;
      }
      showToast(t.farmAlarms.added);
      const prefs = getAlarmPrefs();
      if (!prefs.enabled) {
        prefs.enabled = true;
        saveAlarmPrefs(prefs);
      }
      startAlarmWatcher(fetchActiveBounties, (hits) => handleBountyAlarmHits(hits, getTexts));
      refreshPanel();
    });

    panel.querySelectorAll(".alarm-rule-del").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.closest(".alarm-rule")?.dataset.ruleId;
        const removed = id ? removeAlarmRule(id) : null;
        refreshPanel();
        if (removed) {
          const u = getTexts().undo;
          showToast(u.alarmRemoved, {
            tag: "undo-alarm-rule",
            action: {
              label: u.label,
              onClick: () => {
                restoreAlarmRule(removed.rule, removed.index);
                refreshPanel();
              },
            },
          });
        }
      });
    });
  }

  bindPanelControls();

  container.querySelector("#farm-alarms-btn")?.addEventListener("click", () => {
    alarmPanelOpen = !alarmPanelOpen;
    panel.classList.toggle("collapsed", !alarmPanelOpen);
  });
}
