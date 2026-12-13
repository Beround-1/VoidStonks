import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_RE = /^[A-Z0-9]{6}$/;
const MAX_BODY_BYTES = 512 * 1024;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

function genCode(len = 6) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function json(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error("payload_too_large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

export function createSyncHandler({ storeDir, ttlMs = TTL_MS, rateLimitPerMin = 40 } = {}) {
  const hits = new Map();
  const isRateLimited = (ip) => {
    const now = Date.now();
    const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
    arr.push(now);
    hits.set(ip, arr);
    return arr.length > rateLimitPerMin;
  };

  return async (req, res) => {
    const origin = req.headers.origin || "*";
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };

    if (req.method === "OPTIONS") {
      res.writeHead(204, cors).end();
      return;
    }

    let u;
    try {
      u = new URL(req.url, "http://127.0.0.1");
    } catch {
      return json(res, 400, { ok: false, error: "bad_url" }, cors);
    }

    const route = u.pathname.replace(/^\/sync-api/, "") || "/";

    if (req.method === "GET" && route === "/health") {
      const files = await fs.readdir(storeDir).catch(() => []);
      return json(res, 200, { ok: true, count: files.filter((f) => f.endsWith(".json")).length }, cors);
    }

    if (req.method === "GET" && route === "/pull") {
      const code = String(u.searchParams.get("code") || "").trim().toUpperCase();
      if (!CODE_RE.test(code)) return json(res, 400, { ok: false, error: "invalid_code" }, cors);
      const filePath = path.join(storeDir, `${code}.json`);
      let doc;
      try {
        doc = JSON.parse(await fs.readFile(filePath, "utf8"));
      } catch {
        return json(res, 404, { ok: false, error: "not_found" }, cors);
      }
      if (doc.expiresAt && Date.now() > doc.expiresAt) {
        await fs.unlink(filePath).catch(() => {});
        return json(res, 404, { ok: false, error: "expired" }, cors);
      }
      return json(res, 200, {
        ok: true,
        code,
        updatedAt: doc.updatedAt,
        expiresAt: doc.expiresAt,
        payload: doc.payload,
      }, cors);
    }

    if (req.method === "POST" && route === "/push") {
      const ip = String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "local");
      if (isRateLimited(ip)) return json(res, 429, { ok: false, error: "rate_limited" }, cors);

      let raw;
      try {
        raw = await readBody(req);
      } catch (e) {
        return json(res, e.message === "payload_too_large" ? 413 : 400, { ok: false, error: e.message }, cors);
      }

      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return json(res, 400, { ok: false, error: "invalid_json" }, cors);
      }

      if (!body || typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload)) {
        return json(res, 400, { ok: false, error: "invalid_payload" }, cors);
      }

      await fs.mkdir(storeDir, { recursive: true });
      const reqCode = String(body.code || "").trim().toUpperCase();
      const reqToken = String(body.editToken || "");

      let code = null;
      let editToken = null;
      if (CODE_RE.test(reqCode) && reqToken) {
        const existingPath = path.join(storeDir, `${reqCode}.json`);
        try {
          const existing = JSON.parse(await fs.readFile(existingPath, "utf8"));
          if (existing.editToken === reqToken) {
            code = reqCode;
            editToken = reqToken;
          }
        } catch { /* fall back to new code */ }
      }

      if (!code) {
        for (let i = 0; i < 8; i++) {
          const cand = genCode(6);
          try {
            await fs.access(path.join(storeDir, `${cand}.json`));
          } catch {
            code = cand;
            break;
          }
        }
        code ||= genCode(6);
        editToken = crypto.randomBytes(16).toString("hex");
      }

      const now = Date.now();
      const doc = {
        code,
        editToken,
        updatedAt: now,
        expiresAt: now + ttlMs,
        payload: body.payload,
      };
      const filePath = path.join(storeDir, `${code}.json`);
      const tmpPath = `${filePath}.${crypto.randomBytes(6).toString("hex")}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(doc), "utf8");
      await fs.rename(tmpPath, filePath);

      return json(res, 200, {
        ok: true,
        code,
        editToken,
        updatedAt: now,
        expiresAt: doc.expiresAt,
      }, cors);
    }

    return json(res, 404, { ok: false, error: "not_found" }, cors);
  };
}

export async function purgeExpired(storeDir, now = Date.now()) {
  const files = await fs.readdir(storeDir).catch(() => []);
  let removed = 0;
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const fp = path.join(storeDir, f);
    try {
      const doc = JSON.parse(await fs.readFile(fp, "utf8"));
      if (doc.expiresAt && now > doc.expiresAt) {
        await fs.unlink(fp);
        removed++;
      }
    } catch { /* ignore */ }
  }
  return removed;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.SYNC_PORT) || 47910;
  const host = process.env.SYNC_HOST || "127.0.0.1";
  const storeDir = process.env.SYNC_DIR || "/var/lib/voidstonks-sync";
  await fs.mkdir(storeDir, { recursive: true });
  const server = http.createServer(createSyncHandler({ storeDir }));
  server.listen(port, host, () => {
    console.log(`[voidstonks-sync] listening on http://${host}:${port} dir=${storeDir}`);
  });
  setInterval(() => purgeExpired(storeDir).catch(() => {}), 6 * 60 * 60 * 1000).unref();
}
