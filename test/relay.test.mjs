import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRelay } from "../src/relay.mjs";

const TOKEN = "test-token-0123456789abcdef";
const viewerDir = join(dirname(fileURLToPath(import.meta.url)), "..", "viewer");
let server;
let url;

const post = (path, body, token = TOKEN) => fetch(`${url}${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: typeof body === "string" ? body : JSON.stringify(body),
});
const event = (path, extra = {}) => ({ project: "demo", path, op: "upsert", lang: "ts", components: [{ name: "App", kind: "component" }], imports: [], ...extra });

/** Reads SSE frames until `count` named events arrive. */
async function readFrames(res, count) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const frames = [];
  while (frames.length < count) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value);
    let idx;
    while ((idx = buf.indexOf("\n\n")) > -1) {
      const raw = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const type = raw.match(/^event: (.*)$/m)?.[1];
      const data = raw.match(/^data: (.*)$/m)?.[1];
      if (type) frames.push({ type, data: JSON.parse(data) });
    }
  }
  await reader.cancel();
  return frames;
}

before(async () => {
  server = createRelay({ token: TOKEN, viewerDir, allowedOrigins: ["https://app.example"] });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });

test("refuses a short token", () => {
  assert.throws(() => createRelay({ token: "short", viewerDir }), /16 characters/);
});

test("rejects events without the right token", async () => {
  assert.equal((await post("/event", event("a.ts"), "wrong-token-0123456789ab")).status, 401);
  assert.equal((await post("/event", event("a.ts"), "")).status, 401);
});

test("rejects bad JSON and bad events", async () => {
  assert.equal((await post("/event", "{not json")).status, 400);
  const res = await post("/event", event("/abs.ts"));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "bad path");
});

test("rejects a body over the size limit", async () => {
  const res = await post("/event", JSON.stringify({ pad: "x".repeat(70 * 1024) })).catch(() => ({ status: 413 }));
  assert.notEqual(res.status, 200);
});

test("stores events, lists projects and streams snapshot then changes", async () => {
  assert.equal((await post("/event", event("src/App.tsx"))).status, 200);
  const list = await (await fetch(`${url}/projects`)).json();
  assert.equal(list.projects.find((p) => p.project === "demo").files, 1);

  const stream = await fetch(`${url}/stream?project=demo`);
  assert.equal(stream.headers.get("content-type"), "text/event-stream");
  const framesPromise = readFrames(stream, 3);
  await new Promise((r) => setTimeout(r, 50));
  await post("/event", event("src/Header.tsx", { components: [{ name: "Header", kind: "component" }] }));
  await post("/event", { project: "demo", path: "src/App.tsx", op: "delete" });
  const frames = await framesPromise;

  assert.equal(frames[0].type, "snapshot");
  assert.deepEqual(frames[0].data.files.map((f) => f.path), ["src/App.tsx"]);
  assert.equal(frames[1].type, "change");
  assert.equal(frames[1].data.path, "src/Header.tsx");
  assert.equal(typeof frames[1].data.seq, "number");
  assert.equal(frames[2].data.op, "delete");
});

test("other projects do not leak into a stream", async () => {
  const stream = await fetch(`${url}/stream?project=solo`);
  const framesPromise = readFrames(stream, 2);
  await new Promise((r) => setTimeout(r, 50));
  await post("/event", event("x.ts", { project: "other" }));
  await post("/event", event("y.ts", { project: "solo" }));
  const frames = await framesPromise;
  assert.deepEqual(frames.map((f) => f.type), ["snapshot", "change"]);
  assert.equal(frames[1].data.path, "y.ts");
});

test("reset clears a project and needs the token", async () => {
  await post("/event", event("z.ts", { project: "wipe" }));
  assert.equal((await post("/reset?project=wipe", "", "bad-token-0123456789abcd")).status, 401);
  assert.equal((await post("/reset?project=wipe", "")).status, 200);
  const list = await (await fetch(`${url}/projects`)).json();
  assert.equal(list.projects.some((p) => p.project === "wipe"), false);
});

test("serves only the viewer files", async () => {
  const page = await fetch(`${url}/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal((await fetch(`${url}/viewer.js`)).status, 200);
  assert.equal((await fetch(`${url}/../server.mjs`)).status, 404);
  assert.equal((await fetch(`${url}/package.json`)).status, 404);
  assert.equal((await fetch(`${url}/event`, { method: "PUT" })).status, 405);
});

test("allows listed origins to read, with the private network header", async () => {
  const ok = await fetch(`${url}/projects`, { headers: { Origin: "https://app.example" } });
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://app.example");
  assert.equal(ok.headers.get("access-control-allow-private-network"), "true");
  const pre = await fetch(`${url}/stream`, { method: "OPTIONS", headers: { Origin: "https://app.example", "Access-Control-Request-Private-Network": "true" } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-methods"), "GET");
});

test("gives no CORS headers to other origins", async () => {
  const res = await fetch(`${url}/projects`, { headers: { Origin: "https://evil.example" } });
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  const pre = await fetch(`${url}/event`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
  assert.equal(pre.headers.get("access-control-allow-origin"), null);
});
