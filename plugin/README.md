# Viz-it Live plugin

Watch your coding agent build. Files, components and connections appear on a live graph as Claude writes them. Only file paths, symbol names and import targets leave the file, never code, and they go only to a relay on 127.0.0.1.

## Use

1. Install: `/plugin install viz-it-live --marketplace Atharva-Pandkar/viz-it-live`
2. Run `/viz-it-live:viz-live`, or ask Claude to "start Viz-it Live".
3. Open http://127.0.0.1:4545, or the Live tab at https://visualize-it-ebon.vercel.app/#workspace.

## What the plugin contains

- `hooks/hooks.json`: a PostToolUse hook that runs `scripts/viz-hook.mjs` after Write, Edit, MultiEdit and NotebookEdit. It sends an outline of the file to the local relay. It always exits with code 0.
- `skills/viz-live`: starts and stops the relay with `scripts/start.mjs`.
- `scripts/server.mjs`, `src/`, `viewer/`: the relay and the viewer.

The plugin needs Node.js 20 or later. Full documentation: https://github.com/Atharva-Pandkar/viz-it-live
