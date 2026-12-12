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

## Start

1. Start the relay and the viewer:
   ```
   npm start
   ```
   The first start makes a random token in `~/.viz-live/token`. The hook reads the token from that file.
2. Open http://127.0.0.1:4545.
3. To see a demo without an agent, run `npm run demo` in a second terminal.

## Connect Claude Code

Add this hook to `.claude/settings.json` in the project that the agent works on, or to `~/.claude/settings.json` for all projects. Use the absolute path of this repository.

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit|NotebookEdit",
        "hooks": [{ "type": "command", "command": "node D:/Viz-it-live/hook/viz-hook.mjs" }]
      }
    ]
  }
}
```

The hook always exits with code 0. If the relay is not running, the agent continues as usual.

## Connect other agents

Any agent or file watcher can send one file:

```
node hook/viz-hook.mjs --file src/App.tsx --agent codex
```

To show a project that already exists before the agent starts, send all of its files once:

```
node hook/viz-hook.mjs --scan path/to/project
```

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
| `VIZ_LIVE_HOST` | `127.0.0.1` | Relay host |
| `VIZ_LIVE_URL` | `http://127.0.0.1:4545` | Relay URL that the hook uses |
| `VIZ_LIVE_TOKEN` | contents of `~/.viz-live/token` | Token for POST requests |
| `VIZ_LIVE_AGENT` | `claude` | Agent name in the activity feed |

## Security

- The relay listens on 127.0.0.1 only.
- POST `/event` and POST `/reset` need the bearer token.
- The relay accepts only identifiers, relative paths and known kinds. It rejects bodies over 64 KB and more than 500 events in 10 seconds.
- The relay keeps state in memory only. A restart clears it.

## Test

```
npm test
```
