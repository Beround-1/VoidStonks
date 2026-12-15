import { test } from "node:test";
import assert from "node:assert/strict";
import { hubInstant } from "../deploy/js/utils/hub_time.js";

test("world-state timestamps ignore missing, invalid and epoch sentinels", () => {
  for (const value of [undefined, null, "", "0", "bad", "1970-01-01T00:00:00.000Z"]) {
    assert.equal(hubInstant(value), null);
  }
  assert.equal(hubInstant("2026-12-15T04:00:00+02:00"), Date.UTC(2026, 11, 15, 2));
});
