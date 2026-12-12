/* Turns a file on disk into an outline event and sends it to the relay.
   Used by the Claude Code hook, by the --file command for other agents, and by --scan. */
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, basename, sep } from "node:path";
import { outlineSource, resolveImport, langOf } from "./outline.mjs";

const MAX_FILE_BYTES = 512 * 1024;
const SEND_TIMEOUT_MS = 1500;
const MAX_SCAN_FILES = 500;
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", "target", "vendor", ".next", "coverage", "__pycache__", ".venv", "venv"]);

const toPosix = (p) => p.split(sep).join("/");

/** The nearest folder above the file that holds .git, or the fallback folder. */
export function findProjectRoot(filePath, fallback) {
  let dir = dirname(resolve(filePath));
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return fallback ? resolve(fallback) : dirname(resolve(filePath));
    dir = parent;
  }
}

/** Builds the event for one file. Returns null for a file in a language that is not known. */
export function buildEvent(absPath, { root, agent = "agent" }) {
  const relPath = toPosix(relative(root, absPath));
  if (!langOf(relPath) || relPath.startsWith("..")) return null;
  const project = basename(root).replace(/[^\w.\- ]/g, "-").slice(0, 80) || "project";
  if (!existsSync(absPath)) return { project, path: relPath, op: "delete", agent };
  if (statSync(absPath).size > MAX_FILE_BYTES) return null;
  const outline = outlineSource(relPath, readFileSync(absPath, "utf8"));
  const exists = (p) => existsSync(join(root, p)) && statSync(join(root, p)).isFile();
  const imports = outline.importSpecs.map((spec) => resolveImport(relPath, spec, outline.lang, exists));
  return { project, path: relPath, op: "upsert", agent, lang: outline.lang, components: outline.components, imports };
}

/** Sends one event. Never throws: a missing relay must not stop the agent. */
export async function sendEvent(event, { url, token }) {
  try {
    const res = await fetch(`${url}/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/** Lists the code files under a folder, up to MAX_SCAN_FILES. */
export function listCodeFiles(root) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (found.length >= MAX_SCAN_FILES) return;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".")) walk(full); }
      else if (langOf(entry.name)) found.push(full);
    }
  };
  walk(root);
  return found;
}
