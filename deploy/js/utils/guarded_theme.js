const themes = [
  ["operations", "Центр операций"],
  ["observatory", "Обсерватория"],
  ["field", "Полевой терминал"],
];
const storageKey = "guarded-squad-theme";
const root = document.documentElement;
function apply(value) {
  root.dataset.guardTheme = themes.some(([id]) => id === value) ? value : themes[0][0];
}
try {
  apply(localStorage.getItem(storageKey));
} catch {
  apply(null);
}

function mount() {
  const host = document.querySelector("[data-theme-switch]");
  if (!host) return;
  const label = document.createElement("label");
  label.textContent = "Тема";
  const select = document.createElement("select");
  for (const [id, text] of themes) select.add(new Option(text, id));
  select.value = root.dataset.guardTheme;
  select.addEventListener("change", () => {
    apply(select.value);
    try {
      localStorage.setItem(storageKey, select.value);
    } catch {
      // The current page can still change themes when storage is unavailable.
    }
  });
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) {
      apply(event.newValue);
      select.value = root.dataset.guardTheme;
    }
  });
  label.append(select);
  host.replaceChildren(label);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
else mount();
