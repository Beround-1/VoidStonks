import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

globalThis.document ??= { createElement: () => ({ getContext: () => null }) };
const { state } = await import("../deploy/js/state.js");
const { OCRService } = await import("../deploy/js/services/scanner/ocr.service.js");
const { rejillaConClasico } = await import("../deploy/js/services/scanner/ocr_engine.service.js");
const { nuevoEstadoIdioma } = await import("../deploy/js/utils/vision/idioma_juego.js");

const ruDict = JSON.parse(
  fs.readFileSync(path.resolve("deploy/assets/json/ocr_names_ru.json"), "utf8"),
);

beforeEach(() => {
  state.visionSettings = { ocrLang: "eng", gameLang: "auto" };
  state.itemsDatabase = {};
  state.ducatsDatabase = {};
  OCRService._idiomaJuego = nuevoEstadoIdioma();
  OCRService._nombresOCR = { ru: ruDict };
  OCRService.cachedDbItems = [];
  OCRService._matcherLang = "eng";
});

test("ocr_names_ru.json содержит записи и кириллические якоря", () => {
  assert.ok(Object.keys(ruDict).length > 500);
  assert.deepEqual(ruDict["Акариус Прайм: Ствол"], ["Akarius Prime Barrel", "АКАРИУС"]);
});

test("OCRService распознаёт русские названия деталей прайм и чертежей", () => {
  state.visionSettings.gameLang = "ru";
  assert.equal(OCRService.idiomaMatcher(), "rus");

  const m1 = OCRService.getValidItemMatch("Акариус Прайм: Ствол");
  assert.equal(m1?.originalName, "Akarius Prime Barrel");

  const m2 = OCRService.getValidItemMatch("2X ЧЕРТЁЖ: Форма");
  assert.equal(m2?.originalName, "2X Forma Blueprint");

  const m3 = OCRService.getValidItemMatch("ЧЕРТЁЖ: Форма");
  assert.equal(m3?.originalName, "Forma Blueprint");
});

test("OCRService.anotaIdioma переключает ocrLang на rus при обнаружении русского клиента", () => {
  OCRService.anotaIdioma("ИНВЕНТАРЬ");
  OCRService.anotaIdioma("НАГРАДЫ");
  OCRService.anotaIdioma("РЕЛИКВИЯ");
  assert.equal(OCRService.idiomaMatcher(), "rus");
  assert.equal(state.visionSettings.ocrLang, "rus");
});

test("rejillaConClasico возвращает true для русского языка", () => {
  state.visionSettings.gameLang = "ru";
  assert.equal(rejillaConClasico(), true);
});
