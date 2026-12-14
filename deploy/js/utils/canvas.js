const FRAME_MS = 1000 / 12;
const FULL_TURN = Math.PI * 2;
const GOLD = "213, 172, 106";
const SILVER = "158, 197, 220";

function starField(count) {
  let seed = 1729;
  const sample = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    x: sample(),
    y: sample(),
    size: 0.55 + sample() * 1.05,
    phase: sample() * FULL_TURN,
    speed: 1.2 + sample() * 3,
    gold: i % 6 === 0,
  }));
}

function point(x, y, radiusX, radiusY, angle) {
  return [x + Math.cos(angle) * radiusX, y + Math.sin(angle) * radiusY];
}

export function initCanvas() {
  const canvas = document.getElementById("void-traces-canvas");
  const ctx = canvas?.getContext("2d", { alpha: true });
  if (!ctx) return;

  const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const stars = starField(90);
  let width, height, timer, frame;
  let theme, accent;
  let elapsed = 0;

  function themeAccent() {
    if (theme !== document.body.className) {
      theme = document.body.className;
      const value = getComputedStyle(document.body).getPropertyValue("--active-theme-color").trim();
      const hex = /^#([\da-f]{6})$/i.exec(value)?.[1];
      accent = hex ? [0, 2, 4].map(index => Number.parseInt(hex.slice(index, index + 2), 16)).join(", ") : SILVER;
    }
    return accent;
  }

  function arc(x, y, rx, ry, from, to, color, thickness = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    for (let step = 0; step <= 40; step++) {
      const at = from + (to - from) * step / 40;
      const coords = point(x, y, rx, ry, at);
      if (step === 0) ctx.moveTo(...coords);
      else ctx.lineTo(...coords);
    }
    ctx.stroke();
  }

  function ring(side, time, shade) {
    const left = side === -1;
    const rx = Math.min(460, Math.max(112, width * .24));
    const inset = Math.min(width * .18, Math.max(width * .05, (width - 1190) * .24));
    const x = left ? inset - rx : width - inset + rx;
    const y = height * (left ? .67 : .39);
    const ry = Math.min(520, height * .71);
    const middle = left ? 0 : Math.PI;
    arc(x, y, rx + 16, ry + 25, middle - 1.21, middle + 1.21, `rgba(${SILVER}, .12)`);
    arc(x, y, rx, ry, middle - 1.22, middle + 1.22, `rgba(${GOLD}, .38)`);
    arc(x, y, rx - 4, ry - 7, middle - 1.22, middle + 1.22, `rgba(${GOLD}, .10)`);
    arc(x, y, rx - 25, ry - 39, middle - 1.12, middle + 1.12, `rgba(${shade}, .17)`);

    ctx.strokeStyle = `rgba(${GOLD}, .26)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -9; i <= 9; i++) {
      const angle = middle + i * .11;
      const tickLength = i % 3 === 0 ? 9 : 4;
      ctx.moveTo(...point(x, y, rx + 4, ry + 6, angle));
      ctx.lineTo(...point(x, y, rx + 4 + tickLength, ry + 6 + tickLength, angle));
    }
    ctx.stroke();

    const phase = time / 31 + (left ? .17 : .58);
    const position = phase % 1;
    const angle = middle - 1.17 + position * 2.34;
    const fade = Math.sin(position * Math.PI);
    arc(x, y, rx, ry, angle - .15, angle, `rgba(${GOLD}, ${.62 * fade})`, 1.3);
    const [px, py] = point(x, y, rx, ry, angle);
    ctx.fillStyle = `rgba(${GOLD}, ${.8 * fade})`;
    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    const shade = themeAccent();
    const compact = width < 700;
    const count = compact ? 34 : stars.length;
    for (let index = 0; index < count; index++) {
      const star = stars[index];
      const x = star.x * width;
      const y = (star.y * height + time * star.speed) % height;
      const edgeFade = Math.min(1, y / 20, (height - y) / 20);
      const opacity = (.19 + Math.sin(star.phase + time * .37) * .10) * edgeFade;
      ctx.fillStyle = `rgba(${star.gold ? GOLD : SILVER}, ${opacity})`;
      ctx.fillRect(x, y, star.size, star.size);
    }
    if (!compact) {
      ring(-1, time, shade);
      ring(1, time, shade);
    }
  }

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.25) * .8;
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    draw(preference?.matches ? 0 : elapsed);
  }

  function schedule() {
    if (preference?.matches || document.hidden) return;
    timer = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        elapsed += FRAME_MS / 1000;
        draw(elapsed);
        schedule();
      });
    }, FRAME_MS);
  }

  function syncMotion() {
    clearTimeout(timer);
    if (frame !== undefined) globalThis.cancelAnimationFrame?.(frame);
    if (preference?.matches) draw(0);
    schedule();
  }

  window.addEventListener("resize", resize);
  document.addEventListener?.("visibilitychange", syncMotion);
  preference?.addEventListener("change", syncMotion);
  resize();
  schedule();
}
