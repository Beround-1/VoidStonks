export function marketStats(series, coverage) {
  const price = series[0]?.[0],
    volume = series[0]?.[1] || 0;
  const change = (i) => (price && series[i]?.[0] ? 100 * (price / series[i][0] - 1) : null);
  const sum = (a, b) => series.slice(a, b).reduce((s, p) => s + (p?.[1] || 0), 0);
  const full = (n) => coverage.length >= n && coverage.slice(0, n).every(Boolean);
  const week = full(7) ? sum(0, 7) : null,
    prior = sum(7, 14);
  return {
    price,
    volume,
    week,
    day: change(1),
    seven: change(7),
    month: change(30),
    surge: full(8) && sum(1, 8) >= 14 ? (volume * 7) / sum(1, 8) : null,
    growth: full(14) && prior >= 10 ? 100 * (week / prior - 1) : null,
  };
}

export function damage(g, m, t) {
  const crit = g.crit * (m.point ? 2.5 : 1);
  const multiplier = g.multi * (m.vital ? 2.2 : 1);
  const rate = g.rate * (m.speed ? 1.6 : 1);
  const base = (1 + (m.serration ? 1.65 : 0) + t.buff / 100) * (1 + crit * (multiplier - 1)) * (m.split ? 1.9 : 1);
  const weakness = t.faction === 1 ? g.physical?.[0] : t.faction === 2 ? g.physical?.[1] : 0;
  const bonus = (t.faction === 1 && t.element === 2) || (t.faction === 2 && t.element === 3);
  const raw =
    (g.base * (1 + (t.element ? 1.8 : 0) + (bonus ? 0.9 : 0) + (m.heat ? 0.9 : 0)) + (weakness || 0) * 0.5) * base * t.head;
  const hit = (raw * 300) / (300 + t.armor);
  const dps = (hit * g.mag) / ((g.mag - 1) / rate + Math.max(1 / rate, g.reload));
  const shots = Math.ceil((t.hp * (t.sp ? 2.5 : 1)) / hit - 1e-10);
  const pauses = Math.floor((shots - 1) / g.mag);
  return { crit, hit, dps, shots, time: (shots - 1) / rate + pauses * Math.max(0, g.reload - 1 / rate) };
}
