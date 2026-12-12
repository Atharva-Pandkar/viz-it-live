/* Shared settings for the relay and the hook. The relay listens on the loopback address only. */
import { homedir } from "node:os";
import { join } from "node:path";

export const STATE_DIR = join(homedir(), ".viz-live");
export const RELAY_HOST = "127.0.0.1";
export const DEFAULT_PORT = 4545;
export const relayPort = () => Number(process.env.VIZ_LIVE_PORT || DEFAULT_PORT);
export const relayUrl = () => `http://${RELAY_HOST}:${relayPort()}`;

/** Web origins that may read the stream: the hosted Visualize-it app and local dev servers. */
export const DEFAULT_ORIGINS = ["https://visualize-it-ebon.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173"];
export const allowedOrigins = () => (process.env.VIZ_LIVE_ORIGINS
  ? process.env.VIZ_LIVE_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
  : DEFAULT_ORIGINS);
