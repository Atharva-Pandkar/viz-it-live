import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeEvent, LIMITS } from "../plugin/src/validate.mjs";

const base = { project: "my-app", path: "src/App.tsx", op: "upsert", lang: "ts", components: [{ name: "App", kind: "component" }], imports: [{ target: "react", external: true }] };

test("accepts a clean event and drops unknown fields", () => {
  const r = sanitizeEvent({ ...base, source: "export default function App() {}", components: [{ name: "App", kind: "component", body: "code" }] });
  assert.equal(r.ok, true);
  assert.equal(r.event.source, undefined);
  assert.deepEqual(r.event.components, [{ name: "App", kind: "component" }]);
  assert.equal(r.event.agent, "agent");
});

test("rejects a component name that holds code", () => {
  assert.equal(sanitizeEvent({ ...base, components: [{ name: "x = () => fetch('/steal')", kind: "function" }] }).ok, false);
});

test("rejects bad paths", () => {
  for (const path of ["/etc/passwd", "C:/x.js", "../up.js", "a/../../b.js", "", "a\nb.js"]) {
    assert.equal(sanitizeEvent({ ...base, path }).ok, false, path);
  }
});

test("rejects bad project, op, kind, agent and import", () => {
  assert.equal(sanitizeEvent({ ...base, project: "a/b" }).ok, false);
  assert.equal(sanitizeEvent({ ...base, op: "drop" }).ok, false);
  assert.equal(sanitizeEvent({ ...base, components: [{ name: "A", kind: "macro" }] }).ok, false);
  assert.equal(sanitizeEvent({ ...base, agent: "<script>" }).ok, false);
  assert.equal(sanitizeEvent({ ...base, imports: [{ target: "a b", external: true }] }).ok, false);
  assert.equal(sanitizeEvent({ ...base, imports: [{ target: "../x", external: false }] }).ok, false);
  assert.equal(sanitizeEvent({ ...base, imports: [{ target: "x" }] }).ok, false);
  assert.equal(sanitizeEvent(null).ok, false);
});

test("rejects too many components", () => {
  const many = Array.from({ length: LIMITS.maxComponents + 1 }, (_, i) => ({ name: `C${i}`, kind: "function" }));
  assert.equal(sanitizeEvent({ ...base, components: many }).ok, false);
});

test("delete events carry no outline", () => {
  const r = sanitizeEvent({ project: "my-app", path: "src/Old.tsx", op: "delete", components: [{ name: "X", kind: "class" }] });
  assert.deepEqual(r.event, { project: "my-app", path: "src/Old.tsx", op: "delete", agent: "agent" });
});

test("unknown lang becomes unknown", () => {
  assert.equal(sanitizeEvent({ ...base, lang: "<b>" }).event.lang, "unknown");
});
