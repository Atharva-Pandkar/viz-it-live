/* Checks every event at the relay. Only names, paths and kinds pass,
   so a client cannot send source code through the relay even by mistake. */

export const LIMITS = Object.freeze({
  maxBodyBytes: 64 * 1024,
  maxComponents: 300,
  maxImports: 300,
  maxPathLength: 300,
  maxNameLength: 120,
});

const KINDS = new Set(["component", "class", "function", "interface", "type"]);
const OPS = new Set(["upsert", "delete"]);
const PROJECT_RE = /^[\w.\- ]{1,80}$/;
const AGENT_RE = /^[\w.\- ]{1,40}$/;
const NAME_RE = /^[A-Za-z_$][\w$]*$/;
const TARGET_RE = /^[\w$.@/:\-]+$/;

const isRelativePath = (p) => typeof p === "string"
  && p.length > 0 && p.length <= LIMITS.maxPathLength
  && !p.startsWith("/") && !/^[A-Za-z]:/.test(p)
  && !p.split("/").includes("..")
  && /^[\w$.@/\- ()[\]+]+$/.test(p);

function cleanComponents(list) {
  if (!Array.isArray(list) || list.length > LIMITS.maxComponents) return null;
  const ok = list.every((c) => c && typeof c.name === "string" && c.name.length <= LIMITS.maxNameLength
    && NAME_RE.test(c.name) && KINDS.has(c.kind));
  return ok ? list.map((c) => ({ name: c.name, kind: c.kind })) : null;
}

function cleanImports(list) {
  if (!Array.isArray(list) || list.length > LIMITS.maxImports) return null;
  const ok = list.every((i) => i && typeof i.target === "string" && i.target.length <= LIMITS.maxPathLength
    && TARGET_RE.test(i.target) && !i.target.split("/").includes("..") && typeof i.external === "boolean");
  return ok ? list.map((i) => ({ target: i.target, external: i.external })) : null;
}

/** Returns { ok: true, event } with a new clean object, or { ok: false, error }. */
export function sanitizeEvent(raw) {
  if (!raw || typeof raw !== "object") return { ok: false, error: "body must be a JSON object" };
  if (!PROJECT_RE.test(raw.project || "")) return { ok: false, error: "bad project" };
  if (!isRelativePath(raw.path)) return { ok: false, error: "bad path" };
  if (!OPS.has(raw.op)) return { ok: false, error: "bad op" };
  const agent = raw.agent === undefined ? "agent" : raw.agent;
  if (!AGENT_RE.test(agent)) return { ok: false, error: "bad agent" };
  if (raw.op === "delete") return { ok: true, event: { project: raw.project, path: raw.path, op: "delete", agent } };
  const components = cleanComponents(raw.components ?? []);
  if (!components) return { ok: false, error: "bad components" };
  const imports = cleanImports(raw.imports ?? []);
  if (!imports) return { ok: false, error: "bad imports" };
  const lang = typeof raw.lang === "string" && /^[a-z]{1,12}$/.test(raw.lang) ? raw.lang : "unknown";
  return { ok: true, event: { project: raw.project, path: raw.path, op: "upsert", agent, lang, components, imports } };
}
