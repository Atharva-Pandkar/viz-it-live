import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { buildEvent, findProjectRoot, listCodeFiles, sendEvent } from "../src/emit.mjs";

let root;
before(() => {
  root = mkdtempSync(join(tmpdir(), "vizlive-"));
  mkdirSync(join(root, ".git"));
  mkdirSync(join(root, "src", "components"), { recursive: true });
  mkdirSync(join(root, "node_modules", "x"), { recursive: true });
  writeFileSync(join(root, "src", "App.tsx"), `import { Header } from "./components/Header";\nimport React from "react";\nexport default function App() { return <Header/>; }\nconst SECRET = "do-not-send";`);
  writeFileSync(join(root, "src", "components", "Header.tsx"), "export const Header = () => <h1/>;");
  writeFileSync(join(root, "node_modules", "x", "index.js"), "function skip() {}");
  writeFileSync(join(root, "README.md"), "# readme");
});
after(() => rmSync(root, { recursive: true, force: true }));

test("finds the git root above a file", () => {
  assert.equal(findProjectRoot(join(root, "src", "components", "Header.tsx")), root);
});

test("builds an event with names and resolved imports, and no code", () => {
  const ev = buildEvent(join(root, "src", "App.tsx"), { root, agent: "claude" });
  assert.equal(ev.path, "src/App.tsx");
  assert.equal(ev.project, basename(root));
  assert.deepEqual(ev.components, [{ name: "App", kind: "component" }]);
  assert.deepEqual(ev.imports, [
    { target: "src/components/Header.tsx", external: false },
    { target: "react", external: true },
  ]);
  assert.equal(JSON.stringify(ev).includes("do-not-send"), false);
  assert.equal(JSON.stringify(ev).includes("return"), false);
});

test("a missing file becomes a delete event; unknown types are skipped", () => {
  assert.equal(buildEvent(join(root, "src", "Gone.tsx"), { root }).op, "delete");
  assert.equal(buildEvent(join(root, "README.md"), { root }), null);
});

test("lists code files and skips node_modules", () => {
  const files = listCodeFiles(root).map((f) => basename(f)).sort();
  assert.deepEqual(files, ["App.tsx", "Header.tsx"]);
});

test("sendEvent never throws when the relay is down", async () => {
  const r = await sendEvent({ project: "p" }, { url: "http://127.0.0.1:1", token: "x" });
  assert.equal(r.ok, false);
});
