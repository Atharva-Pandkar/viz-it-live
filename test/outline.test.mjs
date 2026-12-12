import { test } from "node:test";
import assert from "node:assert/strict";
import { outlineSource, resolveImport, langOf } from "../plugin/src/outline.mjs";

const names = (o) => o.components.map((c) => `${c.kind}:${c.name}`);

test("finds React components, functions, classes and types in TSX", () => {
  const src = `import React from "react";
export function Header() { return <h1/>; }
export const Card = ({ title }: Props) => <div>{title}</div>;
const helper = (x) => x * 2;
export const Fancy = React.memo(Card);
export class Store {}
export interface Props { title: string }
export type Mode = "a" | "b";
/* function Hidden() {} */`;
  assert.deepEqual(names(outlineSource("src/Header.tsx", src)), [
    "component:Fancy", "component:Header", "component:Card", "function:helper",
    "class:Store", "interface:Props", "type:Mode",
  ]);
});

test("uppercase functions in plain JS without JSX stay functions", () => {
  assert.deepEqual(names(outlineSource("a.js", "function Build() { return 1; }")), ["function:Build"]);
});

test("class that extends React.Component is a component", () => {
  assert.deepEqual(names(outlineSource("a.jsx", "class App extends React.Component {}")), ["component:App"]);
});

test("collects JS import specifiers once each", () => {
  const src = `import a from "./a";\nimport "./side.css";\nexport { b } from "../b";\nconst c = require("lodash");\nimport("./lazy");\nimport a2 from "./a";`;
  assert.deepEqual(outlineSource("x.js", src).importSpecs, ["./a", "./side.css", "../b", "lodash", "./lazy"]);
});

test("python: top-level classes and functions, and imports", () => {
  const src = `import os, sys\nfrom .models import User\nfrom ..core.db import q\nclass Api:\n    def method(self): pass\nasync def handler(): pass\ndef main(): pass`;
  const o = outlineSource("app/api.py", src);
  assert.deepEqual(names(o), ["class:Api", "function:handler", "function:main"]);
  assert.deepEqual(o.importSpecs, [".models", "..core.db", "os", "sys"]);
});

test("go: structs, interfaces, functions and imports", () => {
  const src = `package x\nimport "fmt"\nimport (\n  "net/http"\n  log "github.com/x/log"\n)\ntype Server struct {}\ntype Store interface {}\nfunc (s *Server) Run() {}\nfunc main() {}`;
  const o = outlineSource("main.go", src);
  assert.deepEqual(names(o), ["class:Server", "interface:Store", "function:Run", "function:main"]);
  assert.deepEqual(o.importSpecs, ["fmt", "net/http", "github.com/x/log"]);
});

test("rust: items, mod and use", () => {
  const src = `mod db;\npub mod api;\nuse serde::Serialize;\nuse crate::db::Pool;\npub struct App {}\nenum Mode {}\npub trait Run {}\npub async fn start() {}`;
  const o = outlineSource("src/main.rs", src);
  assert.deepEqual(names(o), ["class:App", "type:Mode", "interface:Run", "function:start"]);
  assert.deepEqual(o.importSpecs, ["mod:db", "mod:api", "serde"]);
});

test("vue and svelte files are one component named after the file", () => {
  assert.deepEqual(names(outlineSource("src/NavBar.vue", "<template/>")), ["component:NavBar"]);
  assert.deepEqual(names(outlineSource("src/Card.svelte", "<div/>")), ["component:Card"]);
});

test("unknown languages return null", () => {
  assert.equal(outlineSource("README.md", "# hi"), null);
  assert.equal(langOf("Makefile"), null);
});

test("resolves relative JS imports to existing files", () => {
  const files = new Set(["src/components/Header.tsx", "src/lib/index.ts"]);
  const exists = (p) => files.has(p);
  assert.deepEqual(resolveImport("src/App.tsx", "./components/Header", "ts", exists), { target: "src/components/Header.tsx", external: false });
  assert.deepEqual(resolveImport("src/App.tsx", "./lib", "ts", exists), { target: "src/lib/index.ts", external: false });
  assert.deepEqual(resolveImport("src/App.tsx", "./NotYet", "ts", exists), { target: "src/NotYet", external: false });
});

test("package imports become external package names", () => {
  assert.deepEqual(resolveImport("a.js", "react-dom/client", "js"), { target: "react-dom", external: true });
  assert.deepEqual(resolveImport("a.js", "@scope/pkg/deep", "js"), { target: "@scope/pkg", external: true });
});

test("resolves python relative and absolute imports", () => {
  const files = new Set(["app/models.py", "core/db/__init__.py"]);
  const exists = (p) => files.has(p);
  assert.deepEqual(resolveImport("app/api.py", ".models", "python", exists), { target: "app/models.py", external: false });
  assert.deepEqual(resolveImport("app/api.py", "core.db", "python", exists), { target: "core/db/__init__.py", external: false });
  assert.deepEqual(resolveImport("app/api.py", "..missing", "python", exists), { target: "missing.py", external: false });
  assert.deepEqual(resolveImport("app/api.py", "requests.auth", "python", exists), { target: "requests", external: true });
});

test("resolves rust mod declarations and keeps crates external", () => {
  const exists = (p) => p === "src/api/mod.rs";
  assert.deepEqual(resolveImport("src/main.rs", "mod:api", "rust", exists), { target: "src/api/mod.rs", external: false });
  assert.deepEqual(resolveImport("src/main.rs", "mod:db", "rust", exists), { target: "src/db.rs", external: false });
  assert.deepEqual(resolveImport("src/main.rs", "serde", "rust", exists), { target: "serde", external: true });
  assert.deepEqual(resolveImport("main.go", "fmt", "go"), { target: "fmt", external: true });
});
