import assert from "node:assert/strict";
import { test } from "node:test";

test("loads and validates the saved theme even when storage is unavailable", async () => {
    const documentElement = { dataset: {} };
    globalThis.document = { documentElement, readyState: "loading", addEventListener() {} };
    try {
        for (const [stored, expected] of [["field", "field"], ["observatory", "observatory"], ["bad", "operations"], [null, "operations"]]) {
            globalThis.localStorage = { getItem() {
                if (stored === null) throw Error("unavailable");
                return stored;
            } };
            await import("../deploy/js/utils/guarded_theme.js?test=" + stored);
            assert.equal(documentElement.dataset.guardTheme, expected);
        }
    } finally {
        delete globalThis.document;
        delete globalThis.localStorage;
    }
});