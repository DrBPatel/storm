import { createContext, useContext } from 'react';
import { DEFAULT_STRINGS, type StringKey } from '../engine/strings';
import type { Module } from '../engine/types';

export interface Language {
  lang: string;
  ui: Record<string, string>;
  /** The untranslated module. Ticks are stored in English, so changing language keeps them. */
  source: Module | null;
}
export const LanguageContext = createContext<Language>({ lang: 'en', ui: DEFAULT_STRINGS, source: null });

export function useLanguage() {
  const { lang, ui, source } = useContext(LanguageContext);
  const t = (key: StringKey, values: Record<string, string | number> = {}) =>
    (ui[key] ?? DEFAULT_STRINGS[key] ?? key).replace(/\{(\w+)\}/g, (all, k: string) => String(values[k] ?? all));
  return { lang, source, t };
}
