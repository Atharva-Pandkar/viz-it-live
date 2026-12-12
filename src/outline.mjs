/* Outline extractor. It reads one source file and keeps only names:
   the components, classes and functions that the file declares, and the imports it uses.
   It never returns source text, so no code leaves the machine. */
import { posix as path } from "node:path";

const LANG_BY_EXT = {
  js: "js", jsx: "js", mjs: "js", cjs: "js", ts: "ts", tsx: "ts",
  py: "python", go: "go", rs: "rust", vue: "vue", svelte: "svelte",
};
const JS_LIKE = new Set(["js", "ts", "vue", "svelte"]);
const JS_RESOLVE_SUFFIXES = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte",
  "/index.ts", "/index.tsx", "/index.js", "/index.jsx"];
const RUST_SKIP_CRATES = new Set(["crate", "self", "super", "std", "core", "alloc"]);

export const extOf = (p) => (p.includes(".") ? p.slice(p.lastIndexOf(".") + 1).toLowerCase() : "");
export const langOf = (p) => LANG_BY_EXT[extOf(p)] || null;

const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "");
const isUpper = (name) => /^[A-Z]/.test(name);
const allMatches = (src, re, group) => [...src.matchAll(re)].map((m) => m[group]).filter(Boolean);
const named = (kind) => (name) => ({ name, kind });

/* ---------- Symbols ---------- */

const JS_FUNCTION = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm;
const JS_CLASS = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/gm;
const JS_ARROW = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=>/gm;
const JS_WRAPPED = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Z][\w$]*)\s*(?::[^=\n]+)?=\s*(?:React\.)?(?:memo|forwardRef|styled[.(])/gm;
const TS_INTERFACE = /^\s*(?:export\s+)?(?:declare\s+)?interface\s+([A-Za-z_$][\w$]*)/gm;
const TS_TYPE = /^\s*(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*=/gm;

function jsSymbols(filePath, src) {
  const code = stripBlockComments(src);
  const hasJsx = ["jsx", "tsx"].includes(extOf(filePath)) || /return\s*\(?\s*<[A-Za-z]/.test(code);
  const fnKind = (name) => (hasJsx && isUpper(name) ? "component" : "function");
  const classKind = /extends\s+(?:React\.)?(?:Pure)?Component\b/.test(code) ? "component" : "class";
  return [
    ...allMatches(code, JS_WRAPPED, 1).map(named("component")),
    ...allMatches(code, JS_FUNCTION, 1).map((name) => ({ name, kind: fnKind(name) })),
    ...allMatches(code, JS_ARROW, 1).map((name) => ({ name, kind: fnKind(name) })),
    ...allMatches(code, JS_CLASS, 1).map(named(classKind)),
    ...allMatches(code, TS_INTERFACE, 1).map(named("interface")),
    ...allMatches(code, TS_TYPE, 1).map(named("type")),
  ];
}

const pySymbols = (src) => [
  ...allMatches(src, /^class\s+([A-Za-z_]\w*)/gm, 1).map(named("class")),
  ...allMatches(src, /^(?:async\s+)?def\s+([A-Za-z_]\w*)/gm, 1).map(named("function")),
];

const goSymbols = (src) => [
  ...allMatches(src, /^type\s+([A-Za-z_]\w*)\s+struct\b/gm, 1).map(named("class")),
  ...allMatches(src, /^type\s+([A-Za-z_]\w*)\s+interface\b/gm, 1).map(named("interface")),
  ...allMatches(src, /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/gm, 1).map(named("function")),
];

function rustSymbols(src) {
  const kinds = { fn: "function", struct: "class", enum: "type", trait: "interface" };
  return [...src.matchAll(/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(fn|struct|enum|trait)\s+([A-Za-z_]\w*)/gm)]
    .map((m) => ({ name: m[2], kind: kinds[m[1]] }));
}

/** A single-file component (Vue, Svelte) is one component named after the file. */
const sfcSymbols = (filePath) => [{ name: path.basename(filePath).replace(/\.\w+$/, ""), kind: "component" }];

function dedupe(symbols) {
  const seen = new Set();
  return symbols.filter((s) => {
    if (seen.has(s.name)) return false;
    seen.add(s.name);
    return true;
  });
}

/* ---------- Import specifiers ---------- */

function jsImportSpecs(src) {
  const code = stripBlockComments(src);
  return [
    ...allMatches(code, /\bimport\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g, 1),
    ...allMatches(code, /\bexport\s+[^'";]*?\s+from\s+['"]([^'"]+)['"]/g, 1),
    ...allMatches(code, /\b(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g, 1),
  ];
}

const pyImportSpecs = (src) => [
  ...allMatches(src, /^\s*from\s+(\.*[\w.]*)\s+import\b/gm, 1),
  ...allMatches(src, /^\s*import\s+([\w.]+(?:\s*,\s*[\w.]+)*)/gm, 1).flatMap((l) => l.split(",").map((s) => s.trim())),
];

const goImportSpecs = (src) => [
  ...allMatches(src, /^import\s+(?:\w+\s+)?"([^"]+)"/gm, 1),
  ...allMatches(src, /^import\s*\(([\s\S]*?)\)/gm, 1).flatMap((block) => allMatches(block, /"([^"]+)"/g, 1)),
];

const rustImportSpecs = (src) => [
  ...allMatches(src, /^\s*(?:pub\s+)?mod\s+([A-Za-z_]\w*)\s*;/gm, 1).map((m) => `mod:${m}`),
  ...allMatches(src, /^\s*(?:pub\s+)?use\s+([A-Za-z_]\w*)::/gm, 1).filter((c) => !RUST_SKIP_CRATES.has(c)),
];

const SYMBOLS = {
  js: jsSymbols, ts: jsSymbols, python: (_, s) => pySymbols(s), go: (_, s) => goSymbols(s),
  rust: (_, s) => rustSymbols(s), vue: sfcSymbols, svelte: sfcSymbols,
};
const IMPORTS = {
  js: jsImportSpecs, ts: jsImportSpecs, vue: jsImportSpecs, svelte: jsImportSpecs,
  python: pyImportSpecs, go: goImportSpecs, rust: rustImportSpecs,
};

/** Returns { lang, components, importSpecs } for one file, or null when the language is not known. */
export function outlineSource(filePath, src) {
  const lang = langOf(filePath);
  if (!lang) return null;
  return {
    lang,
    components: dedupe(SYMBOLS[lang](filePath, src)),
    importSpecs: [...new Set(IMPORTS[lang](src))],
  };
}

/* ---------- Import resolution ---------- */

const packageName = (spec) => (spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);

function resolveJs(fromPath, spec, exists) {
  if (!spec.startsWith(".")) return { target: packageName(spec), external: true };
  const joined = path.normalize(path.join(path.dirname(fromPath), spec));
  const hit = JS_RESOLVE_SUFFIXES.map((s) => joined + s).find((p) => exists(p));
  return { target: hit || joined, external: false };
}

function resolvePython(fromPath, spec, exists) {
  const dots = spec.match(/^\.*/)[0].length;
  const modulePath = spec.slice(dots).split(".").filter(Boolean).join("/");
  let base = dots > 0 ? path.dirname(fromPath) : "";
  for (let i = 1; i < dots; i += 1) base = path.dirname(base);
  const joined = path.normalize(path.join(base, modulePath));
  const hit = [`${joined}.py`, `${joined}/__init__.py`].find((p) => exists(p));
  if (hit) return { target: hit, external: false };
  if (dots > 0) return { target: `${joined}.py`, external: false };
  return { target: spec.split(".")[0], external: true };
}

function resolveRust(fromPath, spec, exists) {
  if (!spec.startsWith("mod:")) return { target: spec, external: true };
  const joined = path.join(path.dirname(fromPath), spec.slice(4));
  const hit = [`${joined}.rs`, `${joined}/mod.rs`].find((p) => exists(p));
  return { target: hit || `${joined}.rs`, external: false };
}

/** Maps an import specifier to a repo-relative file path, or to a package name when it is external. */
export function resolveImport(fromPath, spec, lang, exists = () => false) {
  if (JS_LIKE.has(lang)) return resolveJs(fromPath, spec, exists);
  if (lang === "python") return resolvePython(fromPath, spec, exists);
  if (lang === "rust") return resolveRust(fromPath, spec, exists);
  return { target: spec, external: true };
}
