/* Relay server. Agents POST outline events, viewers read them over Server-Sent Events.
   The relay keeps the latest outline of each file, so a viewer that opens late sees the whole graph. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { sanitizeEvent, LIMITS } from "./validate.mjs";

const HEARTBEAT_MS = 15000;
const RATE_WINDOW_MS = 10000;
const RATE_MAX_EVENTS = 500;
const STATIC_FILES = { "/": "index.html", "/viewer.js": "viewer.js", "/viewer.css": "viewer.css", "/graph.js": "graph.js", "/live-viewer.js": "live-viewer.js" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'",
};

const sendJson = (res, status, body, extra = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...SECURITY_HEADERS, ...extra });
  res.end(JSON.stringify(body));
};

function tokenMatches(header, token) {
  const given = Buffer.from(String(header || "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(token);
  return given.length === want.length && timingSafeEqual(given, want);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > LIMITS.maxBodyBytes) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/** In-memory store: project -> (path -> latest file outline). Every write makes new objects. */
function createStore() {
  let projects = new Map();
  let seq = 0;
  return {
    apply(event) {
      seq += 1;
      const stamped = { ...event, seq, ts: Date.now() };
      const files = new Map(projects.get(event.project) || []);
      if (event.op === "delete") files.delete(event.path);
      else files.set(event.path, stamped);
      projects = new Map(projects).set(event.project, files);
      return stamped;
    },
    reset(project) { projects = new Map([...projects].filter(([p]) => p !== project)); },
    snapshot(project) { return [...(projects.get(project) || new Map()).values()]; },
    list() {
      return [...projects].map(([project, files]) => ({
        project,
        files: files.size,
        updated: Math.max(0, ...[...files.values()].map((f) => f.ts)),
      })).sort((a, b) => b.updated - a.updated);
    },
  };
}

function createRateLimiter() {
  let hits = [];
  return () => {
    const now = Date.now();
    hits = [...hits.filter((t) => now - t < RATE_WINDOW_MS), now];
    return hits.length <= RATE_MAX_EVENTS;
  };
}

/** CORS headers for read-only routes. Only listed origins may read the stream from their own pages. */
function corsHeaders(req, allowedOrigins) {
  const origin = req.headers.origin;
  if (!origin || !allowedOrigins.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET",
    "Access-Control-Allow-Private-Network": "true",
  };
}

export function createRelay({ token, viewerDir, allowedOrigins = [] }) {
  if (!token || token.length < 16) throw new Error("relay token must have at least 16 characters");
  const store = createStore();
  const allowEvent = createRateLimiter();
  let clients = new Set();

  const broadcast = (project, type, data) => {
    const frame = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    clients.forEach((c) => { if (c.project === project) c.res.write(frame); });
  };

  async function handleEvent(req, res) {
    if (!tokenMatches(req.headers.authorization, token)) return sendJson(res, 401, { ok: false, error: "bad token" });
    if (!allowEvent()) return sendJson(res, 429, { ok: false, error: "too many events" });
    let raw;
    try { raw = JSON.parse(await readBody(req)); } catch (err) { return sendJson(res, 400, { ok: false, error: err.message }); }
    const checked = sanitizeEvent(raw);
    if (!checked.ok) return sendJson(res, 400, checked);
    const stamped = store.apply(checked.event);
    broadcast(stamped.project, "change", stamped);
    return sendJson(res, 200, { ok: true, seq: stamped.seq });
  }

  function handleReset(req, res, url) {
    if (!tokenMatches(req.headers.authorization, token)) return sendJson(res, 401, { ok: false, error: "bad token" });
    const project = url.searchParams.get("project") || "";
    store.reset(project);
    broadcast(project, "reset", { project });
    return sendJson(res, 200, { ok: true });
  }

  function handleStream(req, res, url) {
    const project = url.searchParams.get("project") || "";
    res.writeHead(200, {
      "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive",
      ...SECURITY_HEADERS, ...corsHeaders(req, allowedOrigins),
    });
    res.write(`event: snapshot\ndata: ${JSON.stringify({ project, files: store.snapshot(project) })}\n\n`);
    const client = { project, res };
    clients = new Set(clients).add(client);
    const beat = setInterval(() => res.write(": ping\n\n"), HEARTBEAT_MS);
    req.on("close", () => {
      clearInterval(beat);
      clients = new Set([...clients].filter((c) => c !== client));
    });
  }

  async function handleStatic(res, pathname) {
    const file = STATIC_FILES[pathname];
    if (!file) return sendJson(res, 404, { ok: false, error: "not found" });
    try {
      const body = await readFile(join(viewerDir, file));
      res.writeHead(200, { "Content-Type": MIME[extname(file)], ...SECURITY_HEADERS });
      return res.end(body);
    } catch {
      return sendJson(res, 404, { ok: false, error: "not found" });
    }
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://relay.local");
    const route = `${req.method} ${url.pathname}`;
    if (route === "POST /event") return void handleEvent(req, res);
    if (route === "POST /reset") return handleReset(req, res, url);
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(req, allowedOrigins));
      return res.end();
    }
    if (route === "GET /stream") return handleStream(req, res, url);
    if (route === "GET /projects") return sendJson(res, 200, { ok: true, projects: store.list() }, corsHeaders(req, allowedOrigins));
    if (req.method === "GET") return void handleStatic(res, url.pathname);
    return sendJson(res, 405, { ok: false, error: "method not allowed" });
  });
  server.on("close", () => clients.forEach((c) => c.res.end()));
  return server;
}
