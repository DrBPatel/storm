import { useSyncExternalStore } from 'react';
import { BUILTINS } from './content';
import { readStored } from './engine/io';
import { applyEdit } from './engine/lifecycle';
import type { Module } from './engine/types';

const MODULES = 'pathways.modules';
const RECORDS = 'pathways.records';

export interface CompletionRecord {
  id: string;
  moduleId: string;
  moduleTitle: string;
  score: number;
  max: number;
  completedAt: string;
}

interface State {
  modules: Module[];
  records: CompletionRecord[];
  /** Shown to the person when saving fails or saved data can't be read. */
  problem: string | null;
}

function load(): State {
  let problem: string | null = null;
  const saved: Module[] = [];
  let records: CompletionRecord[] = [];
  try {
    for (const raw of Object.values(JSON.parse(localStorage.getItem(MODULES) ?? '{}') as object)) {
      const r = readStored(raw);
      if (r.ok) saved.push(r.module);
      else problem = `A saved module could not be opened: ${r.error}`;
    }
    const parsed: unknown = JSON.parse(localStorage.getItem(RECORDS) ?? '[]');
    if (Array.isArray(parsed)) records = parsed as CompletionRecord[];
  } catch {
    problem = 'Saved work could not be read from this browser.';
  }
  const savedIds = new Set(saved.map((m) => m.id));
  return { modules: [...BUILTINS.filter((m) => !savedIds.has(m.id)), ...saved], records, problem };
}

let state = load();
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (state.problem) set({ problem: null });
  } catch {
    set({ problem: 'This browser could not save your work. Export the module now so you don’t lose it.' });
  }
}

const isPristine = (m: Module) => BUILTINS.includes(m);
const persistModules = () =>
  write(MODULES, Object.fromEntries(state.modules.filter((m) => !isPristine(m)).map((m) => [m.id, m])));

export const getModule = (id: string) => state.modules.find((m) => m.id === id);
export const isBuiltin = (id: string) => BUILTINS.some((m) => m.id === id);
export const isChangedBuiltin = (m: Module) => isBuiltin(m.id) && !isPristine(m);

/** Write a module as is. Used for new modules and status changes. */
export function putModule(m: Module) {
  const exists = state.modules.some((x) => x.id === m.id);
  set({ modules: exists ? state.modules.map((x) => (x.id === m.id ? m : x)) : [...state.modules, m] });
  persistModules();
}

/** Save an edit. Returns true when the edit undid a review. */
export function editModule(after: Module): boolean {
  const before = getModule(after.id);
  const saved = before ? applyEdit(before, after) : after;
  putModule(saved);
  return before !== undefined && before.status !== 'draft' && saved.status === 'draft';
}

/** Add an outside module without ever overwriting one that is here. */
export function addModule(m: Module): Module {
  const added = getModule(m.id) ? { ...m, id: crypto.randomUUID(), title: `${m.title} (copy)` } : m;
  putModule(added);
  return added;
}

/** Delete a module, or put a built-in one back to its original. */
export function removeModule(id: string) {
  const original = BUILTINS.find((m) => m.id === id);
  set({
    modules: original ? state.modules.map((m) => (m.id === id ? original : m)) : state.modules.filter((m) => m.id !== id),
  });
  persistModules();
}

export function saveRecord(r: CompletionRecord) {
  set({ records: [r, ...state.records.filter((x) => x.id !== r.id)] });
  write(RECORDS, state.records);
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
