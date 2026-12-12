# Showcase Viz-it Live

Two ways to show how the plugin works: a recorded demo that needs no install, and a live demo with Claude Code.

## 1. Recorded demo (30 seconds, no install)

1. Open https://visualize-it-ebon.vercel.app/#workspace.
2. Select the **Live** tab.
3. Select **Watch demo**.

The tab plays a recorded session: Claude builds a small React task app in 17 steps. Point out these moments:

| Time | What happens | What to say |
|---|---|---|
| 0–5 s | `types.ts`, the API client, `tasks.ts` and the `useTasks` hook appear, and links draw between them | "Each file appears when Claude writes it. The lines are imports." |
| 6–12 s | `TaskItem`, `TaskList`, `FilterBar` and `Header` appear with green component dots | "Components are the green dots. We see names only, never code." |
| 13–15 s | `App.tsx` and `main.tsx` appear and link to the components | "The graph shows how the app fits together while it is built." |
| 16–18 s | `TaskList.tsx` pulses and links to the new `EmptyState` | "An edit makes the file pulse. A link can draw before its target file exists, and it completes when the file shows up." |
| 19–21 s | `NewTaskForm` appears, and `App.tsx` pulses and links to it | "Each change shows up within about one second." |
| 22–26 s | A Zustand store replaces the `useTasks` hook, and `useTasks.ts` fades out | "A refactor shows as links that move and a file that is removed." |

The activity feed on the right lists each change with its file and agent.

To record the demo again after you change `demo/scenario.mjs`, run `npm run record`. Then copy `demo/recording.json` to `live/demo-recording.json` in the Visualize-it repository.

## 2. Live demo with Claude Code (5 minutes)

### Before the demo

1. Install the plugin:
   ```
   /plugin install viz-it-live --marketplace Atharva-Pandkar/viz-it-live
   ```
2. Make an empty folder, run `git init` in it, and open Claude Code there.
3. Run `/viz-it-live:viz-live`. Leave out `--scan` so that the graph starts empty.
4. Open the Live tab, or http://127.0.0.1:4545, next to the terminal.

### Prompt to use

```
Build a small React + TypeScript task app in src/: a typed Task model, an API client,
a useTasks hook, TaskList, TaskItem, FilterBar, Header and NewTaskForm components,
and an App that uses them. Write one file at a time.
```

Then ask for a refactor, so the audience sees links move:

```
Replace the useTasks hook with a Zustand store in src/store/taskStore.ts and delete the hook.
```

### What to point out

- Each Write or Edit adds or updates a file within about one second.
- The relay gets only paths, names and import targets. Hover a node to show that there is no code.
- The same graph works for Python, Go, Rust, Vue and Svelte.

### If something goes wrong

- **The graph stays empty.** Make sure that the relay runs: open http://127.0.0.1:4545/projects. If it does not answer, run the skill again.
- **The Visualize-it tab shows the setup card.** Allow local network access in the browser, or use http://127.0.0.1:4545.
- **Old files from an earlier run show.** Select the correct project in the Project menu, or restart the relay.

## 3. Scripted demo without Claude

Run the same scenario against a local relay, for example when you have no network:

```
npm start
npm run demo
```

Run each command in its own terminal. Set `DEMO_STEP_MS` to change the speed. The default is 1400 ms for each step.
