#!/usr/bin/env node
/* Demo: plays a small agent that writes a React app file by file into .demo-app,
   and sends each file to the relay, as the Claude Code hook does. */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildEvent, sendEvent } from "../src/emit.mjs";
import { loadToken, relayUrl } from "../src/config.mjs";

const STEP_MS = Number(process.env.DEMO_STEP_MS || 1400);
const root = join(dirname(fileURLToPath(import.meta.url)), "..", ".demo-app");

const STEPS = [
  ["src/api/client.ts", `export async function getJson(url: string) { return (await fetch(url)).json(); }\nexport const BASE_URL = "/api";`],
  ["src/types.ts", `export interface Task { id: string; title: string; done: boolean }\nexport type Filter = "all" | "open" | "done";`],
  ["src/api/tasks.ts", `import { getJson } from "./client";\nimport type { Task } from "../types";\nexport function listTasks(): Promise<Task[]> { return getJson("/tasks"); }\nexport function saveTask(t: Task) { return getJson("/tasks/" + t.id); }`],
  ["src/hooks/useTasks.ts", `import { useEffect, useState } from "react";\nimport { listTasks } from "../api/tasks";\nexport function useTasks() { const [t, s] = useState([]); useEffect(() => { listTasks().then(s); }, []); return t; }`],
  ["src/components/TaskItem.tsx", `import type { Task } from "../types";\nexport function TaskItem({ task }: { task: Task }) { return <li>{task.title}</li>; }`],
  ["src/components/TaskList.tsx", `import { TaskItem } from "./TaskItem";\nimport { useTasks } from "../hooks/useTasks";\nexport function TaskList() { const tasks = useTasks(); return <ul>{tasks.map((t) => <TaskItem task={t} />)}</ul>; }`],
  ["src/components/FilterBar.tsx", `import type { Filter } from "../types";\nexport const FilterBar = ({ value }: { value: Filter }) => <nav>{value}</nav>;`],
  ["src/components/Header.tsx", `import { motion } from "framer-motion";\nexport function Header() { return <motion.h1>Tasks</motion.h1>; }\nexport function Logo() { return <svg />; }`],
  ["src/App.tsx", `import { Header } from "./components/Header";\nimport { TaskList } from "./components/TaskList";\nimport { FilterBar } from "./components/FilterBar";\nexport default function App() { return <main><Header /><FilterBar value="all" /><TaskList /></main>; }`],
  ["src/main.tsx", `import { createRoot } from "react-dom/client";\nimport App from "./App";\ncreateRoot(document.getElementById("root")!).render(<App />);`],
  ["src/components/TaskList.tsx", `import { TaskItem } from "./TaskItem";\nimport { useTasks } from "../hooks/useTasks";\nimport { EmptyState } from "./EmptyState";\nexport function TaskList() { const tasks = useTasks(); return tasks.length ? <ul>{tasks.map((t) => <TaskItem task={t} />)}</ul> : <EmptyState />; }\nexport function TaskCount() { return <span />; }`],
  ["src/components/EmptyState.tsx", `export function EmptyState() { return <p>No tasks yet</p>; }`],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const token = loadToken();
  if (!token) throw new Error("no token: start the relay first with npm start");
  const transport = { url: relayUrl(), token };
  rmSync(root, { recursive: true, force: true });
  await fetch(`${transport.url}/reset?project=.demo-app`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  for (const [rel, body] of STEPS) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
    const result = await sendEvent(buildEvent(abs, { root, agent: "demo-agent" }), transport);
    process.stdout.write(`${result.ok ? "sent" : "FAILED"} ${rel}\n`);
    await sleep(STEP_MS);
  }
}

main().catch((err) => { process.stderr.write(`${err.message}\n`); process.exit(1); });
