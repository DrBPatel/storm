import { useSyncExternalStore } from 'react';
import { readTranslation } from './engine/io';
import type { Translation } from './engine/translate';
import type { Db } from './host';

/** Saved translations, one per module and language. Kept in this browser, and with the hosted page when there is one. */
const KEY = 'pathways.translations';
const COLLECTION = 'translations';
const idOf = (t: { moduleId: string; lang: string }) => `${t.moduleId}.${t.lang}`;
const docId = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, (c) => `~${c.codePointAt(0)!.toString(16)}~`).slice(0, 190);

interface State { all: Translation[]; problem: string | null }

function load(): Translation[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.flatMap((t) => readTranslation(t) ?? []) : [];
  } catch {
    return [];
  }
}

let state: State = { all: load(), problem: null };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state.all));
  } catch {
    set({ problem: 'This browser could not save your translation. Export the module now so you don’t lose it.' });
  }
}

let db: Db | null = null;
let remote = new Map<string, string>();
const waiting = new Map<string, ReturnType<typeof setTimeout>>();
const writing = new Set<string>();

function queue(id: string, wait = 600) {
  if (!db) return;
  clearTimeout(waiting.get(id));
  waiting.set(id, setTimeout(() => void upload(id), wait));
}

async function upload(id: string) {
  if (writing.has(id)) return queue(id);
  waiting.delete(id);
  writing.add(id);
  try {
    const t = state.all.find((x) => idOf(x) === id);
    const doc = db!.collection(COLLECTION).doc(docId(id));
    if (t) {
      const json = JSON.stringify(t);
      if (json !== remote.get(id)) await doc.set({ json });
      remote.set(id, json);
    } else {
      await doc.delete();
      remote.delete(id);
    }
  } catch {
    set({ problem: 'This translation is saved in this browser only. Export the module if you need a copy.' });
  } finally {
    writing.delete(id);
  }
}

export function connectTranslations(found: Db) {
  found.collection(COLLECTION).onSnapshot((snap) => {
    if (snap.metadata.fromCache) return;
    db = found;
    const next = new Map<string, string>();
    let all = state.all;
    const newerHere: string[] = [];
    for (const d of snap.docs) {
      const json = d.data()?.json;
      if (typeof json !== 'string') continue;
      let t: Translation | null = null;
      try { t = readTranslation(JSON.parse(json)); } catch { /* skip an unreadable one */ }
      if (!t) continue;
      const id = idOf(t);
      next.set(id, json);
      if (waiting.has(id) || writing.has(id)) continue;
      const here = all.find((x) => idOf(x) === id);
      if (here && here.updatedAt > t.updatedAt) newerHere.push(id);
      else all = [...all.filter((x) => idOf(x) !== id), t];
    }
    all = all.filter((t) => next.has(idOf(t)) || !remote.has(idOf(t)) || waiting.has(idOf(t)) || writing.has(idOf(t)));
    remote = next;
    set({ all });
    persist();
    // Newer here, or made before the page connected.
    for (const t of all) if (newerHere.includes(idOf(t)) || !next.has(idOf(t))) queue(idOf(t), 0);
  }, () => { db = null; });
}

export const getTranslation = (moduleId: string, lang: string) => state.all.find((t) => t.moduleId === moduleId && t.lang === lang);

export function putTranslation(t: Translation) {
  set({ all: [...state.all.filter((x) => idOf(x) !== idOf(t)), t], problem: null });
  persist();
  queue(idOf(t));
}

export function dropTranslations(moduleId: string, lang?: string) {
  const gone = state.all.filter((t) => t.moduleId === moduleId && (!lang || t.lang === lang));
  if (!gone.length) return;
  set({ all: state.all.filter((t) => !gone.includes(t)) });
  persist();
  gone.forEach((t) => queue(idOf(t)));
}

export const useTranslations = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
