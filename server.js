/**
 * IRCTC Seat Scanner — Fullstack server
 * - Serves built React app from /client/dist
 * - Proxies IRCTC API at /api/*
 * Deploy on Render as a single Web Service (free tier)
 */

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const url = require("url");

const PORT = process.env.PORT || 3001;
const IRCTC_ORIGIN = "https://www.irctc.co.in";
const TIMEOUT_MS = 25000;

let cookies = "";
let cookiesFetchedAt = 0;
const COOKIE_TTL = 8 * 60 * 1000;

const DIST = path.join(__dirname, "client", "dist");

// ── MIME types ────────────────────────────────────────────────────────────────
const MIME = {
  ".html": "text/html",
  ".js":   "application/javascript",
  ".jsx":  "application/javascript",
  ".css":  "text/css",
  ".svg":  "image/svg+xml",
  ".png":  "image/png",
  ".ico":  "image/x-icon",
  ".json": "application/json",
  ".woff": "font/woff",
  ".woff2":"font/woff2",
};

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

// ── Core HTTPS helper ─────────────────────────────────────────────────────────
function httpsReq(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () =>
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() })
      );
      res.on("error", reject);
    });
    const t = setTimeout(() => req.destroy(new Error(`Timeout ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS);
    req.on("error", (e) => { clearTimeout(t); reject(e); });
    req.on("close", () => clearTimeout(t));
    if (body) req.write(body);
    req.end();
  });
}

// ── IRCTC session ─────────────────────────────────────────────────────────────
async function refreshCookies() {
  log("Refreshing IRCTC cookies...");
  try {
    const res = await httpsReq({
      hostname: "www.irctc.co.in",
      path: "/online-charts/",
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Upgrade-Insecure-Requests": "1",
      },
    });
    const raw = res.headers["set-cookie"] || [];
    cookies = raw.map((c) => c.split(";")[0]).join("; ");
    cookiesFetchedAt = Date.now();
    log(`Cookies OK: ${raw.length} set (status ${res.status})`);
  } catch (e) {
    log(`Cookie refresh failed: ${e.message}`);
    cookiesFetchedAt = Date.now();
  }
}

async function irctcPost(apiPath, payload) {
  if (!cookiesFetchedAt || Date.now() - cookiesFetchedAt > COOKIE_TTL) {
    await refreshCookies();
  }
  const body = JSON.stringify(payload);
  const res = await httpsReq({
    hostname: "www.irctc.co.in",
    path: `/online-charts/api/${apiPath}`,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
      "Origin": IRCTC_ORIGIN,
      "Referer": `${IRCTC_ORIGIN}/online-charts/`,
      "Cookie": cookies,
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin",
    },
  }, body);
  log(`IRCTC /${apiPath} → ${res.status} (${res.body.length}b)`);
  return res;
}

// ── Serve a static file ───────────────────────────────────────────────────────
function serveFile(res, filePath) {
  const ext = path.extname(filePath);
  const mime = MIME[ext] || "application/octet-stream";
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { "Content-Type": mime });
    res.end(content);
  } catch {
    // Fall back to index.html for SPA routing
    try {
      const index = fs.readFileSync(path.join(DIST, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(index);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  }
}

// ── HTTP server ───────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const { pathname } = url.parse(req.url);

  // CORS for API routes only
  if (pathname.startsWith("/api/")) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  }

  // Health check
  if (pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, cookies: !!cookies }));
    return;
  }

  // API proxy
  if (req.method === "POST" && pathname.startsWith("/api/")) {
    const apiPath = pathname.slice(5);
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        log(`> ${apiPath}`);
        let r = await irctcPost(apiPath, payload);
        if (r.status === 403) {
          log("  403 → refreshing cookies...");
          cookies = ""; cookiesFetchedAt = 0;
          r = await irctcPost(apiPath, payload);
        }
        res.writeHead(r.status, { "Content-Type": "application/json" });
        res.end(r.body || "{}");
      } catch (e) {
        log(`  ERROR: ${e.message}`);
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // Static file serving (React build)
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(DIST, safePath);
  serveFile(res, filePath);
});

server.listen(PORT, () => {
  log(`✅ Server on port ${PORT}`);
  refreshCookies().catch(() => {});
});

server.on("error", (e) => {
  console.error("Server error:", e.message);
  process.exit(1);
});