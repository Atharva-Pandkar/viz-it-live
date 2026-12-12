# Viz-it Live

Viz-it Live shows a coding agent building a project in real time. The graph shows each file, component, class and function, and each connection between them, at the moment that the agent writes it. The graph never shows code.

## How it works

```
coding agent ──(hook: names + imports only)──▶ relay (127.0.0.1:4545) ──(Server-Sent Events)──▶ viewer
```

1. A hook runs after each file write or edit. It reads the file on your machine and keeps only names: components, classes, functions, types and import targets.
2. The hook sends that outline to the relay. The relay checks each event again and rejects anything that is not a name, a path or a kind.
3. The viewer draws new files and components with an animation. New connections draw from the importing file to the target file.

Code never leaves your machine. Only file paths, symbol names and import targets go to the relay.

To show the plugin to other people, see [DEMO.md](DEMO.md).

## Install as a Claude Code plugin

Run this command in Claude Code (version 2.1.275 or later):

```
/plugin install viz-it-live --marketplace Atharva-Pandkar/viz-it-live
```

For older versions, run these two commands:

```
/plugin marketplace add Atharva-Pandkar/viz-it-live
/plugin install viz-it-live@viz-it-live
```

Then run `/viz-it-live:viz-live`, or ask Claude to "start Viz-it Live". The skill starts the relay and gives you two viewer links:

- The local viewer: http://127.0.0.1:4545
- The Visualize-it viewer: https://visualize-it-ebon.vercel.app/live.html

The plugin adds the hook for you. You do not need the next sections.

## Start without the plugin

1. Start the relay and the viewer:
   ```
   npm start
   ```
2. Open http://127.0.0.1:4545.
3. To see a demo without an agent, run `npm run demo` in a second terminal.

## Connect Claude Code without the plugin

Add this hook to `.claude/settings.json` in the project that the agent works on, or to `~/.claude/settings.json` for all projects. Use the absolute path of this repository.

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit|NotebookEdit",
        "hooks": [{ "type": "command", "command": "node", "args": ["D:/Viz-it-live/plugin/scripts/viz-hook.mjs"] }]
      }
    ]
  }
}
```

The hook always exits with code 0. If the relay is not running, the agent continues as usual.

## Connect other agents

Any agent or file watcher can send one file:

```
node plugin/scripts/viz-hook.mjs --file src/App.tsx --agent codex
```

To show a project that already exists before the agent starts, send all of its files once:

```
node plugin/scripts/viz-hook.mjs --scan path/to/project
```

## Repository layout

| Folder | What it holds |
|---|---|
| `plugin/` | The Claude Code plugin: manifest, hook, skill, scripts, relay and viewer. This folder is what the plugin directory checks. |
| `.claude-plugin/marketplace.json` | The marketplace that lists the plugin in `plugin/`. |
| `test/`, `demo/` | Tests and the demo agent. They are not part of the plugin. |

## Languages

| Language | What it finds | Connections |
|---|---|---|
| JavaScript, TypeScript (JSX, TSX) | React components, functions, classes, interfaces, types | Relative imports to files, packages |
| Vue, Svelte | One component for each file | Relative imports to files, packages |
| Python | Top-level classes and functions | Relative and local imports, packages |
| Go | Structs, interfaces, functions | Packages |
| Rust | Functions, structs, enums, traits | `mod` files, crates |

The extractor uses regular expressions, not a full parser. It can miss a symbol in unusual code.

## Settings

| Variable | Default | Use |
|---|---|---|
| `VIZ_LIVE_PORT` | `4545` | Relay port |
| `VIZ_LIVE_ORIGINS` | Visualize-it and localhost dev servers | Comma-separated web origins that can read the stream |
| `VIZ_LIVE_AGENT` | `claude` | Agent name in the activity feed |

## Security

- The relay listens on 127.0.0.1 only.
- Only the origins in `VIZ_LIVE_ORIGINS` can read the stream from a web page. The default list holds the Visualize-it site and common local dev servers.
- POST `/event` and POST `/reset` accept only local agents. The relay refuses a request that has an `Origin` header (every web page sends one) or that is not `application/json`. A web page cannot send `application/json` to another origin without a preflight, and the relay never allows a preflight for POST.
- No token or other credential is stored on disk.
- The relay accepts only identifiers, relative paths and known kinds. It rejects bodies over 64 KB and more than 500 events in 10 seconds.
- The relay keeps state in memory only. A restart clears it.

## Test

```
npm test
```
