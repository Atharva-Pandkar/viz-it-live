/* Records the demo scenario as outline events, the same events the hook sends.
   Output: a JSON file that a viewer can play with no relay. Usage: node demo/record.mjs <out.json> */
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { buildEvent } from "../plugin/src/emit.mjs";
import { sanitizeEvent } from "../plugin/src/validate.mjs";
import { PROJECT, STEPS } from "./scenario.mjs";

const STEP_MS = 1600;
const out = process.argv[2];
if (!out) throw new Error("usage: node demo/record.mjs <out.json>");

const base = mkdtempSync(join(tmpdir(), "vizlive-rec-"));
const root = join(base, PROJECT);
try {
  const events = STEPS.map((step, i) => {
    const abs = join(root, step.path);
    if (step.delete) rmSync(abs, { force: true });
    else { mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, step.body); }
    const checked = sanitizeEvent(buildEvent(abs, { root, agent: "claude" }));
    if (!checked.ok) throw new Error(`${step.path}: ${checked.error}`);
    return { at: i * STEP_MS, event: checked.event };
  });
  writeFileSync(out, `${JSON.stringify({ project: PROJECT, events }, null, 1)}\n`);
  process.stdout.write(`recorded ${events.length} events to ${out}\n`);
} finally {
  rmSync(base, { recursive: true, force: true });
}
