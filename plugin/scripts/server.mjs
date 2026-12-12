/* Starts the relay and the viewer on 127.0.0.1. */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRelay } from "../src/relay.mjs";
import { RELAY_HOST, relayPort, allowedOrigins } from "../src/config.mjs";

const viewerDir = join(dirname(fileURLToPath(import.meta.url)), "..", "viewer");

createRelay({ viewerDir, allowedOrigins: allowedOrigins() }).listen(relayPort(), RELAY_HOST, () => {
  process.stdout.write(`Viz-it Live: http://${RELAY_HOST}:${relayPort()}\n`);
});
