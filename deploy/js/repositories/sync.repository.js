const META_KEY = "vs_cloud_sync_meta_v1";

export function syncBaseUrl(loc = globalThis.location) {
  const host = loc?.hostname || "";
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "voidstonks.localhost") {
    return "https://warframe.anisolo.online/sync-api";
  }
  return "/sync-api";
}

export function loadSyncMeta() {
  try {
    const raw = globalThis.localStorage?.getItem(META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSyncMeta(meta) {
  try {
    if (!meta) {
      globalThis.localStorage?.removeItem(META_KEY);
      return;
    }
    globalThis.localStorage?.setItem(META_KEY, JSON.stringify(meta));
  } catch {}
}

export async function pushSyncSnapshot(payload, meta = null, { fetchImpl = globalThis.fetch, base = syncBaseUrl() } = {}) {
  const res = await fetchImpl(`${base}/push`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      payload,
      code: meta?.code || undefined,
      editToken: meta?.editToken || undefined,
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export async function pullSyncSnapshot(code, { fetchImpl = globalThis.fetch, base = syncBaseUrl() } = {}) {
  const clean = String(code || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(clean)) throw new Error("invalid_code");
  const res = await fetchImpl(`${base}/pull?code=${encodeURIComponent(clean)}`, { cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.payload) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}
