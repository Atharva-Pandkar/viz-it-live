#!/usr/bin/env node
/* Viz-it Live sender.
   - As a Claude Code PostToolUse hook: reads the hook JSON on stdin.
   - node viz-hook.mjs --file <path> [--agent name]: for any other coding agent or a file watcher.
   - node viz-hook.mjs --scan <folder>: sends every code file once, to seed the graph.
   It sends names and imports only, never code. It always exits 0 so it never blocks the agent. */
import { resolve } from "node:path";
import { buildEvent, sendEvent, findProjectRoot, listCodeFiles } from "../src/emit.mjs";
import { loadToken, relayUrl } from "../src/config.mjs";

const EDIT_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

const argValue = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

async function sendFile(filePath, { cwd, agent, transport }) {
  const root = findProjectRoot(filePath, cwd);
  const event = buildEvent(resolve(filePath), { root, agent });
  return event ? sendEvent(event, transport) : { ok: true, skipped: true };
}

async function main() {
  const token = loadToken();
  if (!token) return;
  const transport = { url: relayUrl(), token };
  const agent = argValue("--agent") || process.env.VIZ_LIVE_AGENT || "claude";

  const scanDir = argValue("--scan");
  if (scanDir) {
    const root = resolve(scanDir);
    const files = listCodeFiles(root);
    for (const f of files) {
      const event = buildEvent(f, { root, agent });
      if (event) await sendEvent(event, transport);
    }
    process.stdout.write(`sent ${files.length} files from ${root}\n`);
    return;
  }

  const file = argValue("--file");
  if (file) {
    const result = await sendFile(file, { cwd: process.cwd(), agent, transport });
    if (!result.ok) process.stderr.write(`viz-live: ${result.error || result.status}\n`);
    return;
  }

  const input = JSON.parse((await readStdin()) || "{}");
  const filePath = input.tool_input?.file_path || input.tool_input?.notebook_path;
  if (!EDIT_TOOLS.has(input.tool_name) || !filePath) return;
  await sendFile(filePath, { cwd: input.cwd, agent, transport });
}

main().catch(() => {}).finally(() => process.exit(0));
