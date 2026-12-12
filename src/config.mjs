/* Shared settings for the relay and the hook. The token lives in ~/.viz-live/token. */
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

export const CONFIG_DIR = join(homedir(), ".viz-live");
export const TOKEN_FILE = join(CONFIG_DIR, "token");
export const DEFAULT_PORT = 4545;
/** Web origins that may read the stream: the hosted Visualize-it app and local dev servers. */
export const DEFAULT_ORIGINS = ["https://visualize-it-ebon.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173"];
export const allowedOrigins = () => (process.env.VIZ_LIVE_ORIGINS
  ? process.env.VIZ_LIVE_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
  : DEFAULT_ORIGINS);
export const relayUrl = () => process.env.VIZ_LIVE_URL || `http://127.0.0.1:${process.env.VIZ_LIVE_PORT || DEFAULT_PORT}`;

/** Reads the token. If createIfMissing is true and no token exists, makes a random one. */
export function loadToken({ createIfMissing = false } = {}) {
  if (process.env.VIZ_LIVE_TOKEN) return process.env.VIZ_LIVE_TOKEN;
  if (existsSync(TOKEN_FILE)) return readFileSync(TOKEN_FILE, "utf8").trim();
  if (!createIfMissing) return null;
  mkdirSync(CONFIG_DIR, { recursive: true });
  const token = randomBytes(24).toString("hex");
  writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
  return token;
}
