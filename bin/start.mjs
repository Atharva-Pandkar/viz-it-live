#!/usr/bin/env node
/* Starts the relay in the background if it is not running, and can send a project once.
   node bin/start.mjs [--scan <folder>] [--stop] */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG_DIR, loadToken, relayUrl } from "../src/config.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PID_FILE = join(CONFIG_DIR, "relay.pid");
const WAIT_STEPS = 20;
const WAIT_MS = 150;
const HOSTED_VIEWER = "https://visualize-it-ebon.vercel.app/live.html";

const argValue = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function isRunning() {
  try {
    return (await fetch(`${relayUrl()}/projects`, { signal: AbortSignal.timeout(800) })).ok;
  } catch {
    return false;
  }
}

function stop() {
  if (!existsSync(PID_FILE)) return "The relay is not running from this plugin.";
  const pid = Number(readFileSync(PID_FILE, "utf8"));
  try { process.kill(pid); } catch { /* already gone */ }
  rmSync(PID_FILE, { force: true });
  return `Stopped the relay (pid ${pid}).`;
}

async function start() {
  if (await isRunning()) return "The relay is already running.";
  loadToken({ createIfMissing: true });
  mkdirSync(CONFIG_DIR, { recursive: true });
  const child = spawn(process.execPath, [join(ROOT, "server.mjs")], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  writeFileSync(PID_FILE, String(child.pid));
  for (let i = 0; i < WAIT_STEPS; i += 1) {
    if (await isRunning()) return `Started the relay (pid ${child.pid}).`;
    await sleep(WAIT_MS);
  }
  throw new Error("the relay did not start: is the port in use? Set VIZ_LIVE_PORT to another port.");
}

async function main() {
  if (process.argv.includes("--stop")) {
    process.stdout.write(`${stop()}\n`);
    return;
  }
  process.stdout.write(`${await start()}\n`);
  const scanDir = argValue("--scan");
  if (scanDir) {
    const hook = spawn(process.execPath, [join(ROOT, "hook", "viz-hook.mjs"), "--scan", resolve(scanDir)], { stdio: "inherit" });
    await new Promise((r) => hook.on("close", r));
  }
  process.stdout.write(`Local viewer: ${relayUrl()}\nVisualize-it viewer: ${HOSTED_VIEWER}\n`);
}

main().catch((err) => { process.stderr.write(`viz-live: ${err.message}\n`); process.exit(1); });
