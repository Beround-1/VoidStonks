import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

globalThis.document ??= { createElement: () => ({ getContext: () => null }) };
const { state } = await import("../deploy/js/state.js");
const { syncBaseUrl, pushSyncSnapshot, pullSyncSnapshot } = await import("../deploy/js/repositories/sync.repository.js");
const { buildSyncSnapshot, applySyncSnapshot, pushCloudSync, pullCloudSync, clearCloudSyncMeta } = await import("../deploy/js/services/inventory/cloud_sync.service.js");
const { createSyncHandler, purgeExpired } = await import("../self-host/sync-server.mjs");

test("syncBaseUrl выбирает локальный /sync-api на продакшене и полный URL на localhost", () => {
  assert.equal(syncBaseUrl({ hostname: "warframe.anisolo.online" }), "/sync-api");
  assert.equal(syncBaseUrl({ hostname: "localhost" }), "https://warframe.anisolo.online/sync-api");
  assert.equal(syncBaseUrl({ hostname: "voidstonks.localhost" }), "https://warframe.anisolo.online/sync-api");
});

test("buildSyncSnapshot и applySyncSnapshot корректно сохраняют и восстанавливают инвентарь с фильтром мусора", () => {
  state.inventory = [{ name: "Axi K14", count: 3 }];
  state.primeInventory = { "Saryn Prime Chassis Blueprint": 2 };
  state.completedParts = new Set(["Saryn Prime Chassis Blueprint"]);

  const snap = buildSyncSnapshot(state);
  assert.equal(snap.v, 1);
  assert.deepEqual(snap.inventory, [{ name: "Axi K14", count: 3 }]);

  const prev = applySyncSnapshot({
    inventory: [{ name: "Lith G1", count: 5 }, { name: "bad<script>", count: 1 }, { name: "Neo N1", count: -3 }],
    primeInventory: { "Volt Prime Neuroptics Blueprint": 1, "bad<img>": 2 },
    completedParts: ["Volt Prime Neuroptics Blueprint"],
  }, state, () => {});

  assert.deepEqual(prev.inventory, [{ name: "Axi K14", count: 3 }]);
  assert.deepEqual(state.inventory, [{ name: "Lith G1", count: 5 }]);
  assert.deepEqual(state.primeInventory, { "Volt Prime Neuroptics Blueprint": 1 });
  assert.equal(state.completedParts.has("Volt Prime Neuroptics Blueprint"), true);
});

test("sync-server + repository + cloud_sync.service выполняют push, обновление по editToken и pull", async () => {
  const dir = await mkdtemp(join(tmpdir(), "vs-sync-test-"));
  const server = http.createServer(createSyncHandler({ storeDir: dir }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/sync-api`;

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  try {
    clearCloudSyncMeta();
    state.inventory = [{ name: "Axi A6", count: 4 }];
    state.primeInventory = { "Glaive Prime Blade": 2 };

    const pushed1 = await pushCloudSync({ base });
    assert.match(pushed1.code, /^[A-Z0-9]{6}$/);
    assert.equal(pushed1.relicsCount, 1);

    state.inventory = [{ name: "Axi A6", count: 7 }];
    const pushed2 = await pushCloudSync({ base });
    assert.equal(pushed2.code, pushed1.code);

    state.inventory = [];
    state.primeInventory = {};
    const pulled = await pullCloudSync(pushed2.code, { base });
    assert.equal(pulled.code, pushed2.code);
    assert.deepEqual(state.inventory, [{ name: "Axi A6", count: 7 }]);
    assert.deepEqual(state.primeInventory, { "Glaive Prime Blade": 2 });

    await assert.rejects(() => pullSyncSnapshot("ZZZZZZ", { base }), /not_found/);
    await assert.rejects(() => pushSyncSnapshot(null, null, { base }), /invalid_payload/);
    assert.equal(await purgeExpired(dir, Date.now() + 40 * 24 * 60 * 60 * 1000), 1);
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
