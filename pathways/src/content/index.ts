import { readStored } from '../engine/io';
import type { Module } from '../engine/types';

const files = import.meta.glob('./*.json', { eager: true, import: 'default' });

/** Every JSON file in this folder is a built-in module. */
export const BUILTINS: Module[] = Object.entries(files).map(([path, raw]) => {
  const r = readStored(raw);
  if (!r.ok) throw new Error(`${path}: ${r.error}`);
  return r.module;
});

export const COURSE_ID = 'how-to-make-a-module';
