(function () {
  const supported = new Set(Array.from(document.querySelectorAll("[data-set-lang]"), button => button.getAttribute("data-set-lang")));

  function detectLang() {
    let list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (let i = 0; i < list.length; i++) {
      let code = String(list[i] || "").toLowerCase();
      if (code.indexOf("ru") === 0 && supported.has("ru")) return "ru";
      if (code.indexOf("es") === 0) return "es";
      if (code.indexOf("en") === 0) return "en";
    }
    return "en";
  }

  function langFromHash() {
    if (!location.hash) return null;
    let id = location.hash.slice(1);
    let target = document.getElementById(id);
    if (!target) return null;
    let sec = target.closest("[data-lang]");
    let l = sec && sec.getAttribute("data-lang");
    if (supported.has(l)) return l;
    return null;
  }

  function saveLang(l) {
    let s = {};
    try {
      let parsed = JSON.parse(localStorage.getItem("voidStonks_save") || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) s = parsed;
    } catch (e) {}
    s.lang = l;
    try { localStorage.setItem("voidStonks_save", JSON.stringify(s)); } catch (e) {}
  }

  function apply(l) {
    document.documentElement.lang = l;
    let title = document.body.getAttribute("data-title-" + l);
    if (title) document.title = title;
    document.querySelectorAll("[data-lang]").forEach(function (x) {
      x.classList.toggle("show", x.getAttribute("data-lang") === l);
    });
    document.querySelectorAll("[data-set-lang]").forEach(function (b) {
      const selected = b.getAttribute("data-set-lang") === l;
      b.classList.toggle("active", selected);
      b.setAttribute("aria-pressed", String(selected));
    });
  }

  let lang = langFromHash();
  if (!lang) {
    try {
      let saved = JSON.parse(localStorage.getItem("voidStonks_save") || "{}");
      if (saved && supported.has(saved.lang)) lang = saved.lang;
    } catch (e) {}
  }
  if (!lang) lang = document.body.getAttribute("data-default-lang") || detectLang();

  document.querySelectorAll("[data-set-lang]").forEach(function (b) {
    b.addEventListener("click", function () {
      let l = b.getAttribute("data-set-lang");
      apply(l);
      saveLang(l);
    });
  });

  apply(lang);

  if (location.hash) {
    let destino = document.getElementById(location.hash.slice(1));
    if (destino) destino.scrollIntoView();
  }
})();
