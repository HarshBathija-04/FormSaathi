// FormSaathi server — zero-framework Node HTTP.
//   :8080  landing page + summarizer API + extension files (for "try without installing" demo mode)
//   :8081  Demo site 1 — Gramin Bank (HAS /.well-known/formsaathi.json)
//   :8082  Demo site 2 — Sehat Hospital (NO context file; understood from its own pages)
// Starts without any API key. With GROQ_API_KEY set, field explanations come from an AI model (Groq).

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { summarize, llmConfigured, modelName } from "./summarizer.js";
import { scrapeSite, scraperConfigured } from "./scraper.js";
import { converse } from "./converse.js";
import { digitize, explainDoc, metaFromSite } from "./digitize.js";
import { listTemplates, getTemplate, updateMeta } from "./templates.js";
import { sign, verify, publicKeyPem } from "./sign.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "..", "..");
const PORT_API = Number(process.env.PORT_API || 8080);
const PORT_BANK = Number(process.env.PORT_BANK || 8081);
const PORT_HOSPITAL = Number(process.env.PORT_HOSPITAL || 8082);

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf", ".zip": "application/zip",
};

// Each site's public address: from the environment when hosted (a bare host gets https://), else this host + its port.
function siteUrl(req, envName, port) {
  const set = process.env[envName];
  if (set) return (/^https?:\/\//.test(set) ? set : `https://${set}`).replace(/\/$/, "");
  const host = (req.headers.host || "localhost").replace(/:\d+$/, "");
  const proto = req.headers["x-forwarded-proto"] || "http";
  return `${proto}://${host}:${port}`;
}
const apiBase = (req) => siteUrl(req, "PUBLIC_API_URL", PORT_API);

function send(res, status, body, type = "text/plain; charset=utf-8", extra = {}) {
  res.writeHead(status, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", ...extra });
  res.end(body);
}

function serveStatic(req, res, baseDir, { inject = false, noindex = false } = {}) {
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return send(res, 400, "Bad request"); }
  if (urlPath.includes("\0")) return send(res, 404, "<h1>404 — page not found</h1>", MIME[".html"]);
  if (urlPath.endsWith("/")) urlPath += "index.html";
  if (!path.extname(urlPath) && !urlPath.startsWith("/.well-known")) urlPath += ".html";
  const file = path.resolve(baseDir, "." + urlPath);
  if (!file.startsWith(path.resolve(baseDir))) return send(res, 403, "Forbidden");
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, "<h1>404 — page not found</h1>", MIME[".html"]);
    const ext = path.extname(file);
    let body = data;
    if (inject && [".html", ".xml", ".txt"].includes(ext)) {
      body = data.toString("utf8").replaceAll("{{FORMSAATHI_API}}", apiBase(req))
        .replaceAll("{{BANK_URL}}", siteUrl(req, "BANK_URL", PORT_BANK))
        .replaceAll("{{HOSPITAL_URL}}", siteUrl(req, "HOSPITAL_URL", PORT_HOSPITAL));
    }
    send(res, 200, body, MIME[ext] || "application/octet-stream", {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": ext === ".png" ? "public, max-age=86400" : "no-store",
      // the demo bank and hospital are made up: keep them out of search results
      ...(noindex && { "X-Robots-Tag": "noindex, nofollow" }),
    });
  });
}

function readJson(req, limit = 400_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      // stop reading and answer 413; the reply closes the connection (see send in the catch blocks)
      if (size > limit) { req.removeAllListeners("data"); req.pause(); reject(Object.assign(new Error("too large"), { status: 413 })); }
      else chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(new Error("bad json")); }
    });
    req.on("error", reject);
  });
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Admin-Key",
};

// Each call can spend AI and Scrapingdog credits, so one address gets a limited number per minute.
const SUMMARIZE_PER_MIN = Number(process.env.SUMMARIZE_PER_MIN || 30);
const hits = new Map();
const CONVERSE_PER_MIN = Number(process.env.CONVERSE_PER_MIN || 90);
const talkHits = new Map();
setInterval(() => { hits.clear(); talkHits.clear(); }, 60_000).unref();
// shortcut: per-socket-IP fixed window; behind a proxy every user shares one IP (raise SUMMARIZE_PER_MIN there)
const limited = (map, max, req) => {
  const ip = req.socket.remoteAddress || "";
  const n = (map.get(ip) || 0) + 1;
  map.set(ip, n);
  return n > max;
};

async function apiHandler(req, res) {
  const { pathname } = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") return send(res, 204, "", "text/plain", CORS);

  if (pathname === "/api/health") {
    return send(res, 200, JSON.stringify({
      ok: true,
      llm: llmConfigured(),
      model: modelName(),
      scraper: scraperConfigured(),
      message: llmConfigured() ? "AI summarizer ready" : "API key not set — using built-in form reader (voice flow still works)",
    }), MIME[".json"], CORS);
  }

  // What the person said, when the extension can't tell what they meant. Not stored or logged.
  if (pathname === "/api/converse" && req.method === "POST") {
    if (limited(talkHits, CONVERSE_PER_MIN, req)) return send(res, 429, JSON.stringify({ error: "Too many requests, try again in a minute" }), MIME[".json"], CORS);
    try {
      const out = await converse(await readJson(req));
      return send(res, 200, JSON.stringify(out), MIME[".json"], CORS);
    } catch (err) {
      console.error("[converse] failed:", /^Groq \d/.test(err?.message) ? err.message : err?.name || "error"); // status only, never what was said
      return send(res, 200, JSON.stringify({ error: "ai-failed" }), MIME[".json"], CORS);
    }
  }

  // A photo of a paper form → its questions (kiosk and app "scan a paper form"). The photo is not kept.
  // "Explain this document" works the same way: photo in, plain-language explanation out, nothing kept.
  if (["/api/digitize", "/api/explain"].includes(pathname) && req.method === "POST") {
    if (limited(hits, SUMMARIZE_PER_MIN, req)) return send(res, 429, JSON.stringify({ error: "Too many requests, try again in a minute" }), MIME[".json"], CORS);
    try {
      const body = await readJson(req, 6_000_000);
      const run = pathname === "/api/explain" ? explainDoc : digitize;
      return send(res, 200, JSON.stringify(await run(body)), MIME[".json"], CORS);
    } catch (err) {
      return send(res, err.status || 400, JSON.stringify({ error: String(err.message || err) }), MIME[".json"], { ...CORS, ...(err.status && { Connection: "close" }) });
    }
  }

  // Signs or checks a filled form's SHA-256 fingerprint (never the answers themselves).
  if ((pathname === "/api/sign" || pathname === "/api/verify") && req.method === "POST") {
    try {
      const body = await readJson(req, 4000);
      return send(res, 200, JSON.stringify(pathname === "/api/sign" ? sign(body) : verify(body)), MIME[".json"], CORS);
    } catch (err) {
      return send(res, err.status || 400, JSON.stringify({ error: String(err.message || err) }), MIME[".json"], { ...CORS, ...(err.status && { Connection: "close" }) });
    }
  }
  // Form template library: anyone can read the blank forms; only the company (admin key) can change
  // their metadata. Without FORMSAATHI_ADMIN_KEY, changes are allowed only from this machine.
  if (pathname === "/api/templates" && req.method === "GET") return send(res, 200, JSON.stringify(listTemplates()), MIME[".json"], CORS);
  const tm = pathname.match(/^\/api\/templates\/([a-f0-9]{16})(\/enrich)?$/);
  if (tm) {
    if (req.method === "GET" && !tm[2]) {
      const t = getTemplate(tm[1]);
      return send(res, t ? 200 : 404, JSON.stringify(t || { error: "not-found" }), MIME[".json"], CORS);
    }
    const key = process.env.FORMSAATHI_ADMIN_KEY;
    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
      && (!req.headers.origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin));
    const given = String(req.headers["x-admin-key"] || "");
    const ok = key ? given.length === key.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key)) : local;
    if (!ok) return send(res, 403, JSON.stringify({ error: "admin-key" }), MIME[".json"], CORS);
    try {
      const body = await readJson(req, 20000);
      if (req.method === "PUT" && !tm[2]) {
        const t = updateMeta(tm[1], body);
        return send(res, t ? 200 : 404, JSON.stringify(t || { error: "not-found" }), MIME[".json"], CORS);
      }
      if (req.method === "POST" && tm[2]) {
        const t = getTemplate(tm[1]);
        if (!t) return send(res, 404, JSON.stringify({ error: "not-found" }), MIME[".json"], CORS);
        const site = await scrapeSite(String(body.url || ""), { topic: t.title }).catch(() => null);
        if (!site?.pages?.length) return send(res, 200, JSON.stringify({ error: scraperConfigured() ? "unreadable" : "no-scraper" }), MIME[".json"], CORS);
        const meta = await metaFromSite(t, site.pages);
        if (meta.error) return send(res, 200, JSON.stringify(meta), MIME[".json"], CORS);
        // only what the website actually said: never blank out details a company already entered;
        // AI-written text loses the "verified" badge until the company checks it again
        const found = Object.fromEntries(Object.entries(meta).filter(([, v]) => (Array.isArray(v) ? v.length : v)));
        if (!Object.keys(found).length) return send(res, 200, JSON.stringify({ error: "nothing-found" }), MIME[".json"], CORS);
        return send(res, 200, JSON.stringify(updateMeta(tm[1], { ...found, website: String(body.url || ""), verified: false }, "website")), MIME[".json"], CORS);
      }
    } catch (err) {
      return send(res, err.status || 400, JSON.stringify({ error: String(err.message || err) }), MIME[".json"], { ...CORS, ...(err.status && { Connection: "close" }) });
    }
  }
  if (pathname === "/api/public-key") return send(res, 200, publicKeyPem, "text/plain; charset=utf-8", CORS);

  if (pathname === "/api/summarize" && req.method === "POST") {
    if (limited(hits, SUMMARIZE_PER_MIN, req)) return send(res, 429, JSON.stringify({ error: "Too many requests, try again in a minute" }), MIME[".json"], CORS);
    try {
      const body = await readJson(req);
      const started = Date.now();
      // Scrapingdog flow: the extension sent only the form page; the server reads the rest of the site.
      let site = null;
      if (body.scrape) {
        site = await scrapeSite(String(body.url || ""), {
          links: Array.isArray(body.links) ? body.links.slice(0, 150) : [],
          topic: `${body.title || ""} ${body.heading || ""}`,
        }).catch((e) => { console.error("[scraper]", e?.message || e); return null; });
        // site not readable: answer now; the extension reads it from the browser and asks again
        if (!site) return send(res, 200, JSON.stringify({ site: null, ms: Date.now() - started }), MIME[".json"], CORS);
        body.pages = site.pages; body.contextFile = site.contextFile;
      }
      const out = await summarize(body);
      return send(res, 200, JSON.stringify({ ...out, ...(body.scrape ? { site } : {}), ms: Date.now() - started }), MIME[".json"], CORS);
    } catch (err) {
      return send(res, err.status || 400, JSON.stringify({ error: String(err.message || err) }), MIME[".json"], { ...CORS, ...(err.status && { Connection: "close" }) });
    }
  }

  // the "try without installing" loader lives with the server, not inside the extension package
  if (pathname === "/ext/demo-loader.js") {
    req.url = "/demo-loader.js";
    return serveStatic(req, res, path.join(here, "..", "public"));
  }
  // the smartphone app (installable web app): same voice assistant, loaded from /ext/
  if (pathname === "/app") return send(res, 301, "", "text/plain", { Location: "/app/" });
  if (pathname.startsWith("/app/")) {
    req.url = req.url.replace(/^\/app/, "");
    return serveStatic(req, res, path.join(ROOT, "mobile"));
  }
  if (pathname.startsWith("/ext/")) {
    req.url = req.url.replace(/^\/ext/, "");
    return serveStatic(req, res, path.join(ROOT, "extension"));
  }
  return serveStatic(req, res, path.join(here, "..", "public"), { inject: true });
}

function start(port, handler, name) {
  http.createServer((req, res) => {
    // .then() so a synchronous throw (e.g. a malformed %-escape in the URL) is caught too
    // details go to the server log only: the reply must not show file paths or stack text
    Promise.resolve().then(() => handler(req, res)).catch((e) => { console.error("[server]", e?.name || "error", e?.message || ""); if (!res.headersSent) send(res, 500, "Server error"); });
  }).listen(port, "0.0.0.0", () => console.log(`[FormSaathi] ${name} → http://localhost:${port}`));
}

const SITES = {
  api: [PORT_API, apiHandler, "Main screen + API"],
  bank: [PORT_BANK, (q, s) => serveStatic(q, s, path.join(ROOT, "demo-sites", "gramin-bank"), { inject: true, noindex: true }), "Demo 1: Gramin Bank (with context file)"],
  hospital: [PORT_HOSPITAL, (q, s) => serveStatic(q, s, path.join(ROOT, "demo-sites", "sehat-hospital"), { inject: true, noindex: true }), "Demo 2: Sehat Hospital (no context file)"],
};
// Hosts that give each service one port (e.g. Render): SITE=api|bank|hospital serves just that site on $PORT.
const SITE = process.env.SITE || "";
if (SITE && !SITES[SITE]) throw new Error(`SITE must be one of: ${Object.keys(SITES).join(", ")}`);
for (const [key, [port, handler, name]] of Object.entries(SITES)) {
  if (!SITE) start(port, handler, name);
  else if (SITE === key) start(Number(process.env.PORT || port), handler, name);
}
console.log(`[FormSaathi] Site reader: ${scraperConfigured() ? "Scrapingdog (server-side)" : "user's browser (SCRAPINGDOG_API_KEY not set)"}`);
console.log(`[FormSaathi] AI summarizer: ${llmConfigured() ? `on (${modelName()})` : "API key not set — built-in reader in use"}`);
