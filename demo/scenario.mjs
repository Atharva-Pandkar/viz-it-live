/* A scripted agent session: a small task app built file by file, then refactored.
   Each step writes or deletes one file. Used by simulate.mjs (live relay) and record.mjs (recording). */
export const PROJECT = "task-app";

export const STEPS = [
  { path: "src/types.ts", body: `export interface Task { id: string; title: string; done: boolean }\nexport type Filter = "all" | "open" | "done";` },
  { path: "src/api/client.ts", body: `export async function getJson(url: string) { return (await fetch(url)).json(); }\nexport async function postJson(url: string, body: unknown) { return fetch(url, { method: "POST", body: JSON.stringify(body) }); }` },
  { path: "src/api/tasks.ts", body: `import { getJson, postJson } from "./client";\nimport type { Task } from "../types";\nexport function listTasks(): Promise<Task[]> { return getJson("/tasks"); }\nexport function saveTask(t: Task) { return postJson("/tasks", t); }` },
  { path: "src/hooks/useTasks.ts", body: `import { useEffect, useState } from "react";\nimport { listTasks } from "../api/tasks";\nexport function useTasks() { const [t, s] = useState([]); useEffect(() => { listTasks().then(s); }, []); return t; }` },
  { path: "src/components/TaskItem.tsx", body: `import type { Task } from "../types";\nexport function TaskItem({ task }: { task: Task }) { return <li>{task.title}</li>; }` },
  { path: "src/components/TaskList.tsx", body: `import { TaskItem } from "./TaskItem";\nimport { useTasks } from "../hooks/useTasks";\nexport function TaskList() { const tasks = useTasks(); return <ul>{tasks.map((t) => <TaskItem task={t} />)}</ul>; }` },
  { path: "src/components/FilterBar.tsx", body: `import type { Filter } from "../types";\nexport const FilterBar = ({ value }: { value: Filter }) => <nav>{value}</nav>;` },
  { path: "src/components/Header.tsx", body: `import { motion } from "framer-motion";\nexport function Header() { return <motion.h1>Tasks</motion.h1>; }\nexport function Logo() { return <svg />; }` },
  { path: "src/App.tsx", body: `import { Header } from "./components/Header";\nimport { TaskList } from "./components/TaskList";\nimport { FilterBar } from "./components/FilterBar";\nexport default function App() { return <main><Header /><FilterBar value="all" /><TaskList /></main>; }` },
  { path: "src/main.tsx", body: `import { createRoot } from "react-dom/client";\nimport App from "./App";\ncreateRoot(document.getElementById("root")!).render(<App />);` },
  { path: "src/components/TaskList.tsx", body: `import { TaskItem } from "./TaskItem";\nimport { useTasks } from "../hooks/useTasks";\nimport { EmptyState } from "./EmptyState";\nexport function TaskList() { const tasks = useTasks(); return tasks.length ? <ul>{tasks.map((t) => <TaskItem task={t} />)}</ul> : <EmptyState />; }\nexport function TaskCount() { return <span />; }` },
  { path: "src/components/EmptyState.tsx", body: `export function EmptyState() { return <p>No tasks yet</p>; }` },
  { path: "src/components/NewTaskForm.tsx", body: `import { saveTask } from "../api/tasks";\nimport { useState } from "react";\nexport function NewTaskForm() { const [title, setTitle] = useState(""); return <form onSubmit={() => saveTask({ id: "", title, done: false })} />; }` },
  { path: "src/App.tsx", body: `import { Header } from "./components/Header";\nimport { TaskList } from "./components/TaskList";\nimport { FilterBar } from "./components/FilterBar";\nimport { NewTaskForm } from "./components/NewTaskForm";\nexport default function App() { return <main><Header /><NewTaskForm /><FilterBar value="all" /><TaskList /></main>; }` },
  { path: "src/store/taskStore.ts", body: `import { create } from "zustand";\nimport type { Task, Filter } from "../types";\nexport const useTaskStore = create(() => ({ tasks: [] as Task[], filter: "all" as Filter }));\nexport function selectVisible(s: { tasks: Task[] }) { return s.tasks; }` },
  { path: "src/components/TaskList.tsx", body: `import { TaskItem } from "./TaskItem";\nimport { useTaskStore, selectVisible } from "../store/taskStore";\nimport { EmptyState } from "./EmptyState";\nexport function TaskList() { const tasks = useTaskStore(selectVisible); return tasks.length ? <ul>{tasks.map((t) => <TaskItem task={t} />)}</ul> : <EmptyState />; }\nexport function TaskCount() { return <span />; }` },
  { path: "src/hooks/useTasks.ts", delete: true },
];
