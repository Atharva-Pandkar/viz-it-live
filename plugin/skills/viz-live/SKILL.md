---
name: viz-live
description: Start Viz-it Live, a live graph of the files, components and connections that the agent writes, and give the user the viewer link. Use when the user says "start viz live", "show the live graph", "visualize what you build", "watch the agent build", or wants to see components appear as code is written. Also use to stop it ("stop viz live").
---

# Viz-it Live

Viz-it Live draws a graph of the project while you write code. The plugin hook runs after each Write or Edit. It sends only file paths, symbol names and import targets to a relay on 127.0.0.1. It never sends code.

## Start

1. Run this command. Replace `<project>` with the absolute path of the project root:
   ```
   node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" --scan "<project>"
   ```
   The command starts the relay in the background if it is not running. Then it sends an outline of each code file in the project once, so the graph starts complete.
2. Give the user the two viewer links from the output:
   - The local viewer: http://127.0.0.1:4545
   - The Visualize-it viewer: https://visualize-it-ebon.vercel.app/live.html
3. Tell the user that each file you write or edit from now on shows up in the graph.

If the user wants an empty graph that fills up as you build, leave out `--scan`.

## Stop

Run:
```
node "${CLAUDE_SKILL_DIR}/../../scripts/start.mjs" --stop
```

## Problems

- If the output says the port is in use, set `VIZ_LIVE_PORT` to a different port and run the command again. Then tell the user to type the new relay URL in the Relay field of the Visualize-it viewer.
- If the Visualize-it viewer cannot connect, the browser may ask to allow access to the local network. Tell the user to allow it, or to use the local viewer.
- The relay keeps the graph in memory. A restart clears it. Run the start command with `--scan` to fill it again.
