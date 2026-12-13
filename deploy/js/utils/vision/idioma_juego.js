export const PALABRAS_IDIOMA = {
    en: ["INVENTORY", "RELIC", "REWARDS", "TRADE", "BLUEPRINT"],
    es: ["INVENTARIO", "RELIQUIA", "RECOMPENSAS", "INTERCAMBIO", "PLANO"],
    ru: ["ИНВЕНТАРЬ", "РЕЛИКВИЯ", "НАГРАДЫ", "ОБМЕН", "ЧЕРТЕЖ"],
};

export function nuevoEstadoIdioma() {
    return { en: 0, es: 0, ru: 0, detectado: null };
}

export function votaIdioma(estado, texto) {
    if (estado.detectado) return estado;
    const palabras = new Set(
        String(texto ?? "")
            .replaceAll("Ё", "Е")
            .replaceAll("ё", "е")
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .toUpperCase()
            .split(/[^\p{L}]+/u),
    );
    if (PALABRAS_IDIOMA.en.some((p) => palabras.has(p))) estado.en++;
    if (PALABRAS_IDIOMA.es.some((p) => palabras.has(p))) estado.es++;
    if (PALABRAS_IDIOMA.ru.some((p) => palabras.has(p))) estado.ru++;
    const counts = [
        ["en", estado.en || 0],
        ["es", estado.es || 0],
        ["ru", estado.ru || 0],
    ].sort((a, b) => b[1] - a[1]);
    const total = counts[0][1] + counts[1][1] + counts[2][1];
    if (total >= 3 && counts[0][1] - counts[1][1] >= 2) {
        estado.detectado = counts[0][0];
    }
    return estado;
}
