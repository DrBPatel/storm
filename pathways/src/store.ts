import { useSyncExternalStore } from 'react';
import { BUILTINS } from './content';
import { readStored } from './engine/io';
import { applyEdit } from './engine/lifecycle';
import type { Module } from './engine/types';
import { connectTranslations, dropTranslations } from './translations';
import { useDb, type Db, type Snapshot } from './host';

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
  /** True once modules are saved with the hosted page, not only in this browser. */
  synced: boolean;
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
  return { modules: [...BUILTINS.filter((m) => !savedIds.has(m.id)), ...saved], records, problem, synced: false };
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
  queue(m.id);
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
  queue(id);
  if (!original) dropTranslations(id);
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

/*
 * Hosted copy. One document per module, holding its JSON. The browser copy above is kept as well,
 * so an edit made while offline is uploaded next time: the copy with the later updatedAt wins.
 */
const COLLECTION = 'modules';
let db: Db | null = null;
let remote = new Map<string, string>();
const waiting = new Map<string, ReturnType<typeof setTimeout>>();
const writing = new Set<string>();

const docId = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, (c) => `~${c.codePointAt(0)!.toString(16)}~`).slice(0, 190);

/** Save after a pause in typing, one write at a time per module. */
function queue(id: string, wait = 600) {
  if (!db || !state.synced) return;
  clearTimeout(waiting.get(id));
  waiting.set(id, setTimeout(() => void upload(id), wait));
}

async function upload(id: string) {
  if (writing.has(id)) return queue(id);
  waiting.delete(id);
  writing.add(id);
  try {
    const m = getModule(id);
    const doc = db!.collection(COLLECTION).doc(docId(id));
    if (m && !isPristine(m)) {
      const json = JSON.stringify(m);
      if (json !== remote.get(id)) await doc.set({ json });
      remote.set(id, json);
    } else {
      await doc.delete();
      remote.delete(id);
    }
  } catch {
    set({ problem: 'Your changes are saved in this browser only. Export the module if you need a copy.' });
  } finally {
    writing.delete(id);
  }
}

function receive(snap: Snapshot) {
  const next = new Map<string, string>();
  let modules = state.modules;
  let problem = state.problem;
  const newerHere: string[] = [];
  for (const d of snap.docs) {
    const json = d.data()?.json;
    if (typeof json !== 'string') continue;
    let r;
    try { r = readStored(JSON.parse(json)); } catch { continue; }
    if (!r.ok) { problem = `A saved module could not be opened: ${r.error}`; continue; }
    const m = r.module;
    next.set(m.id, json);
    if (waiting.has(m.id) || writing.has(m.id)) continue;
    const here = modules.find((x) => x.id === m.id);
    if (here && !isPristine(here) && here.updatedAt > m.updatedAt) newerHere.push(m.id);
    else if (!here) modules = [...modules, m];
    else if (JSON.stringify(here) !== JSON.stringify(m)) modules = modules.map((x) => (x.id === m.id ? m : x));
  }
  // Gone from the page since last time: someone deleted or reset it on another device.
  for (const id of remote.keys()) {
    if (next.has(id) || waiting.has(id) || writing.has(id)) continue;
    const original = BUILTINS.find((m) => m.id === id);
    modules = original ? modules.map((m) => (m.id === id ? original : m)) : modules.filter((m) => m.id !== id);
  }
  remote = next;
  set({ modules, problem, synced: true });
  persistModules();
  newerHere.forEach((id) => queue(id, 0));
}

/** Resolves when saved modules have arrived, or after 10 seconds without them. */
export function connect(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 10_000);
    void useDb().then((found) => {
      if (!found) return resolve();
      db = found;
      connectTranslations(db);
      db.collection(COLLECTION).onSnapshot(
        (s) => { if (!s.metadata.fromCache) { receive(s); resolve(); } },
        () => { set({ synced: false, problem: 'Changes are now saved in this browser only. Reload the page to reconnect.' }); resolve(); },
      );
    }, () => resolve());
  });
}
