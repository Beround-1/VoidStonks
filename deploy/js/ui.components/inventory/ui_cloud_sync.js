import { state } from "../../state.js";
import { TEXTS } from "../../config.js";
import { escapeHTML, showToast } from "../ui_components.js";
import { inventarioCambiado } from "./ui_inventory.js";
import {
  getCloudSyncMeta,
  pushCloudSync,
  pullCloudSync,
  applySyncSnapshot,
} from "../../services/inventory/cloud_sync.service.js";

const LABELS = {
  en: {
    push: "Cloud Save",
    pushTitle: "Upload inventory & presets to get a 6-char sync code",
    pull: "Load",
    pullTitle: "Restore inventory using a 6-char sync code",
    placeholder: "CODE",
    codeLabel: "Code:",
    copied: "Sync code {code} copied! Valid 30 days.",
    pushed: "Saved to cloud: {code}",
    pulled: "Synced {r} relics & {p} parts",
    undo: "Undo",
    badCode: "Enter a 6-character sync code.",
    err: "Cloud sync failed: {msg}",
    copyTip: "Copy sync code",
  },
  es: {
    push: "Guardar nube",
    pushTitle: "Subir inventario y ajustes para obtener un código de 6 caracteres",
    pull: "Cargar",
    pullTitle: "Restaurar inventario desde otro dispositivo con el código",
    placeholder: "CÓDIGO",
    codeLabel: "Código:",
    copied: "¡Código {code} copiado! Válido 30 días.",
    pushed: "Guardado en nube: {code}",
    pulled: "Sincronizado: {r} reliquias y {p} piezas",
    undo: "Deshacer",
    badCode: "Introduce un código de 6 caracteres.",
    err: "Error de sincronización: {msg}",
    copyTip: "Copiar código",
  },
  ru: {
    push: "В облако",
    pushTitle: "Сохранить инвентарь и пресеты в облако и получить 6-значный код",
    pull: "Загрузить",
    pullTitle: "Загрузить инвентарь с другого устройства по коду",
    placeholder: "КОД",
    codeLabel: "Код:",
    copied: "Код {code} скопирован! Действует 30 дней.",
    pushed: "Сохранено в облако: {code}",
    pulled: "Загружено: {r} реликвий, {p} деталей",
    undo: "Отменить",
    badCode: "Введите 6-значный код синхронизации.",
    err: "Ошибка синхронизации: {msg}",
    copyTip: "Копировать код",
  },
};

function lbl() {
  return LABELS[state.currentLang] || LABELS.en;
}

export function renderCloudSyncBar() {
  const bar = document.getElementById("vs-cloud-sync-bar");
  if (!bar) return;
  const t = lbl();
  const meta = getCloudSyncMeta();
  const codeBadge = meta?.code
    ? `<button type="button" id="vs-cloud-code-btn" class="vs-cloud-sync-code" title="${escapeHTML(t.copyTip)}">${escapeHTML(t.codeLabel)} <b>${escapeHTML(meta.code)}</b></button>`
    : "";
  bar.innerHTML = `
    <button type="button" id="vs-cloud-push-btn" class="vs-cloud-sync-btn" title="${escapeHTML(t.pushTitle)}">☁ ${escapeHTML(t.push)}</button>
    ${codeBadge}
    <div class="vs-cloud-sync-pull">
      <input type="text" id="vs-cloud-code-input" class="vs-cloud-sync-input" maxlength="6" autocomplete="off" spellcheck="false" placeholder="${escapeHTML(t.placeholder)}" aria-label="${escapeHTML(t.pullTitle)}" />
      <button type="button" id="vs-cloud-pull-btn" class="vs-cloud-sync-btn is-pull" title="${escapeHTML(t.pullTitle)}">↓ ${escapeHTML(t.pull)}</button>
    </div>
  `;
}

async function copyCode(code) {
  try {
    await navigator.clipboard.writeText(code);
    showToast(lbl().copied.replace("{code}", code), { type: "success" });
  } catch {
    showToast(lbl().pushed.replace("{code}", code), { type: "success" });
  }
}

export function initCloudSyncUI() {
  const bar = document.getElementById("vs-cloud-sync-bar");
  if (!bar) return;
  renderCloudSyncBar();
  state.subscribe("currentLang", renderCloudSyncBar);

  bar.addEventListener("click", async (e) => {
    const pushBtn = e.target.closest("#vs-cloud-push-btn");
    if (pushBtn) {
      pushBtn.disabled = true;
      try {
        const res = await pushCloudSync();
        renderCloudSyncBar();
        await copyCode(res.code);
      } catch (err) {
        showToast(lbl().err.replace("{msg}", err?.message || "error"), { type: "error" });
      } finally {
        const b = document.getElementById("vs-cloud-push-btn");
        if (b) b.disabled = false;
      }
      return;
    }

    const codeBtn = e.target.closest("#vs-cloud-code-btn");
    if (codeBtn) {
      const code = getCloudSyncMeta()?.code;
      if (code) await copyCode(code);
      return;
    }

    const pullBtn = e.target.closest("#vs-cloud-pull-btn");
    if (pullBtn) {
      const input = document.getElementById("vs-cloud-code-input");
      const code = String(input?.value || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        showToast(lbl().badCode, { type: "error" });
        return;
      }
      pullBtn.disabled = true;
      try {
        const res = await pullCloudSync(code);
        inventarioCambiado();
        globalThis.renderSetTracker?.();
        const u = TEXTS[state.currentLang]?.undo;
        showToast(lbl().pulled.replace("{r}", res.relicsCount).replace("{p}", res.partsCount), {
          type: "success",
          tag: "cloud-sync-pull",
          action: {
            label: u?.label || lbl().undo,
            onClick: () => {
              applySyncSnapshot(res.previous);
              inventarioCambiado();
              globalThis.renderSetTracker?.();
            },
          },
        });
      } catch (err) {
        showToast(lbl().err.replace("{msg}", err?.message || "error"), { type: "error" });
      } finally {
        const b = document.getElementById("vs-cloud-pull-btn");
        if (b) b.disabled = false;
      }
    }
  });
}
