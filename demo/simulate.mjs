/* Demo: plays a small agent that writes a React app file by file into .demo-app,
   and sends each file to the relay, as the Claude Code hook does. */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildEvent, sendEvent } from "../plugin/src/emit.mjs";
import { relayUrl } from "../plugin/src/config.mjs";
import { PROJECT, STEPS } from "./scenario.mjs";

const STEP_MS = Number(process.env.DEMO_STEP_MS || 1400);
const root = join(dirname(fileURLToPath(import.meta.url)), "..", ".demo-app", PROJECT);


const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const transport = { url: relayUrl() };
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, ".git"), { recursive: true });
  await fetch(`${transport.url}/reset?project=${PROJECT}`, { method: "POST", headers: { "Content-Type": "application/json" } });
  for (const { path: rel, body, delete: isDelete } of STEPS) {
    const abs = join(root, rel);
    if (isDelete) rmSync(abs, { force: true });
    else { mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, body); }
    const result = await sendEvent(buildEvent(abs, { root, agent: "demo-agent" }), transport);
    process.stdout.write(`${result.ok ? "sent" : "FAILED"} ${rel}\n`);
    await sleep(STEP_MS);
  }
}

main().catch((err) => { process.stderr.write(`${err.message}\n`); process.exit(1); });
