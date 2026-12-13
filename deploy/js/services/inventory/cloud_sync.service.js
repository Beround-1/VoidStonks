import { state, saveAppState } from "../../state.js";
import {
  loadSyncMeta,
  saveSyncMeta,
  pushSyncSnapshot,
  pullSyncSnapshot,
} from "../../repositories/sync.repository.js";

const VALID_NAME_RE = /^[a-zA-Z0-9 &().'\-]{1,100}$/;
const isValidName = (s) => typeof s === "string" && VALID_NAME_RE.test(s);

export function buildSyncSnapshot(s = state) {
  return {
    v: 1,
    exportedAt: Date.now(),
    inventory: Array.isArray(s.inventory) ? structuredClone(s.inventory) : [],
    primeInventory: s.primeInventory && typeof s.primeInventory === "object" ? structuredClone(s.primeInventory) : {},
    currentActiveSet: s.currentActiveSet || null,
    activeSetParts: Array.isArray(s.activeSetParts) ? [...s.activeSetParts] : [],
    completedParts: Array.from(s.completedParts || []),
    lfgPresets: Array.isArray(s.lfgPresets) ? structuredClone(s.lfgPresets) : [],
    tradePresets: Array.isArray(s.tradePresets) ? structuredClone(s.tradePresets) : [],
    arbSettings: s.arbSettings && typeof s.arbSettings === "object" ? { ...s.arbSettings } : undefined,
  };
}

export function applySyncSnapshot(payload, targetState = state, persist = saveAppState) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("invalid_snapshot");
  }
  const previous = buildSyncSnapshot(targetState);

  if (Array.isArray(payload.inventory)) {
    targetState.inventory = payload.inventory
      .filter((i) => i && isValidName(i.name) && Number.isInteger(i.count) && i.count >= 1 && i.count <= 99999)
      .map((i) => ({ name: i.name, count: i.count }));
  }
  if (payload.primeInventory && typeof payload.primeInventory === "object" && !Array.isArray(payload.primeInventory)) {
    const cleanParts = {};
    for (const [k, v] of Object.entries(payload.primeInventory)) {
      if (isValidName(k) && Number.isInteger(v) && v >= 1 && v <= 99999) cleanParts[k] = v;
    }
    targetState.primeInventory = cleanParts;
  }
  if ("currentActiveSet" in payload) {
    targetState.currentActiveSet = typeof payload.currentActiveSet === "string" ? payload.currentActiveSet : null;
  }
  if (Array.isArray(payload.activeSetParts)) {
    targetState.activeSetParts = payload.activeSetParts.filter((p) => typeof p === "string");
  }
  if (Array.isArray(payload.completedParts)) {
    targetState.completedParts = new Set(payload.completedParts.filter((p) => typeof p === "string"));
  }
  if (Array.isArray(payload.lfgPresets)) {
    targetState.lfgPresets = payload.lfgPresets.slice(0, 50);
  }
  if (Array.isArray(payload.tradePresets)) {
    targetState.tradePresets = payload.tradePresets.slice(0, 50);
  }
  if (payload.arbSettings && typeof payload.arbSettings === "object") {
    targetState.arbSettings = { ...targetState.arbSettings, ...payload.arbSettings };
  }

  persist?.();
  return previous;
}

export function getCloudSyncMeta() {
  return loadSyncMeta();
}

export function clearCloudSyncMeta() {
  saveSyncMeta(null);
}

export async function pushCloudSync(opts = {}) {
  const meta = loadSyncMeta();
  const snapshot = buildSyncSnapshot();
  const res = await pushSyncSnapshot(snapshot, meta, opts);
  const nextMeta = {
    code: res.code,
    editToken: res.editToken,
    updatedAt: res.updatedAt || Date.now(),
    expiresAt: res.expiresAt || null,
  };
  saveSyncMeta(nextMeta);
  return { ...nextMeta, relicsCount: snapshot.inventory.length, partsCount: Object.keys(snapshot.primeInventory).length };
}

export async function pullCloudSync(code, opts = {}) {
  const res = await pullSyncSnapshot(code, opts);
  const previous = applySyncSnapshot(res.payload);
  return {
    code: res.code,
    updatedAt: res.updatedAt,
    previous,
    relicsCount: state.inventory.length,
    partsCount: Object.keys(state.primeInventory).length,
  };
}
