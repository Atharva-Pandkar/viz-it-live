#!/usr/bin/env node
/* Starts the relay and the viewer on 127.0.0.1. */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRelay } from "./src/relay.mjs";
import { loadToken, DEFAULT_PORT, TOKEN_FILE, allowedOrigins } from "./src/config.mjs";

const host = process.env.VIZ_LIVE_HOST || "127.0.0.1";
const port = Number(process.env.VIZ_LIVE_PORT || DEFAULT_PORT);
const token = loadToken({ createIfMissing: true });
const viewerDir = join(dirname(fileURLToPath(import.meta.url)), "viewer");

createRelay({ token, viewerDir, allowedOrigins: allowedOrigins() }).listen(port, host, () => {
  process.stdout.write(`Viz-it Live: http://${host}:${port}\nToken file: ${TOKEN_FILE}\n`);
});
