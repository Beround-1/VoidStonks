// Adapted from WFCD Warframe Hub, lib/shared/time.ts, Apache-2.0.
// Upstream revision b4376f1dfd6f9e442085ac5928b159ac94036cc0.
// This port combines the parse and sentinel checks and uses native timestamps.
export function hubInstant(value) {
  if (!value || value === "0") return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp !== 0 ? timestamp : null;
}
