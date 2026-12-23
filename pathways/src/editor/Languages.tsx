import { useEffect, useRef, useState } from 'react';
import { batches, isFaithful, LANGUAGES, progress, setString, sourceStrings, translatePrompt, type Translation } from '../engine/translate';
import type { Module } from '../engine/types';
import { useSample } from '../host';
import { dropTranslations, getTranslation, putTranslation, useTranslations } from '../translations';
import { Check, Pick, Text } from './fields';

const FAILED: Record<string, string> = {
  not_granted: 'Claude isn’t allowed on this page, so nothing was translated.',
  rate_limited: 'You’ve reached a usage limit. What’s done is saved. Try again later.',
  cancelled: 'Stopped. What’s done is saved.',
};

export function Languages({ module: m }: { module: Module }) {
  const { all, problem } = useTranslations();
  const mine = all.filter((t) => t.moduleId === m.id && LANGUAGES[t.lang]);
  const [lang, setLang] = useState(mine[0]?.lang ?? '');
  const [showAll, setShowAll] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sample, setSample] = useState<Awaited<ReturnType<typeof useSample>>>(null);
  const [running, setRunning] = useState<AbortController | null>(null);
  const [name, setName] = useState('');
  const [read, setRead] = useState(false);
  // Lines being typed stay in view after they stop counting as missing.
  const kept = useRef(new Set<string>());
  useEffect(() => { void useSample().then((s) => setSample(() => s), () => {}); }, []);
  useEffect(() => () => running?.abort(), [running]);

  const t = mine.find((x) => x.lang === lang);
  const p = progress(m, t);
  const strings = sourceStrings(m);
  const missing = new Set(p.missing.map(([path]) => path));
  const first = (path: string) => (path.startsWith('m.urgentCare') ? 0 : 1);
  const rows = [...strings].filter(([path]) => showAll || missing.has(path) || kept.current.has(path)).sort(([a], [b]) => first(a) - first(b));

  const draft = async () => {
    const ctl = new AbortController();
    setRunning(ctl);
    setMessage('Translating. This can take a few minutes.');
    let left = 0;
    const work = batches([...p.missing].sort(([a], [b]) => first(a) - first(b)));
    try {
      for (const [i, batch] of work.entries()) {
        const reply = await sample!.json(translatePrompt(lang, batch), { signal: ctl.signal, cache: false });
        let now: Translation | undefined = getTranslation(m.id, lang);
        if (!now) break; // removed while this was running
        for (const [path, src] of batch) {
          const text = reply && typeof reply === 'object' ? (reply as Record<string, unknown>)[path] : undefined;
          if (typeof text === 'string' && isFaithful(src, text)) now = setString(now, path, src, text);
          else left++;
        }
        putTranslation(now);
        setMessage(`Translated part ${i + 1} of ${work.length}.`);
      }
      setMessage(left ? `Draft ready. ${left} ${left === 1 ? 'line' : 'lines'} changed a number or a marked gap, so ${left === 1 ? 'it was' : 'they were'} left in English.` : 'Draft ready. Someone who reads the language needs to check it.');
    } catch (e) {
      setMessage(FAILED[(e as { code?: string }).code ?? ''] ?? 'The translation stopped early. What’s done is saved. Try again.');
    } finally {
      setRunning(null);
    }
  };

  return (
    <>
      <p>Parents see a language menu once a translation has been started. A published module only offers checked languages.</p>
      <Pick label="Language" value={lang} onChange={(l) => { kept.current.clear(); setLang(l); setMessage(null); setRead(false); }} empty="Choose a language"
        options={Object.entries(LANGUAGES).map(([id, l]) => {
          const x = mine.find((y) => y.lang === id);
          return { value: id, label: `${l.english}${x ? `: ${progress(m, x).checked ? 'checked' : 'started'}` : ''}` };
        })} />
      {problem && <p className="notice" role="alert">{problem}</p>}
      {lang && !t && <button type="button" className="btn btn-primary" onClick={() => putTranslation({ moduleId: m.id, lang, strings: {}, updatedAt: new Date().toISOString() })}>Start {LANGUAGES[lang].english}</button>}
      {t && (
        <>
          <p><strong>{p.total - p.missing.length} of {p.total} lines translated.</strong> {p.checked ? `Checked by ${t.checkedBy!.name} on ${t.checkedBy!.date}.` : 'Not checked. Parents see a warning.'}</p>
          {sample && p.missing.length > 0 && (running
            ? <button type="button" className="btn" onClick={() => running.abort()}>Stop</button>
            : <button type="button" className="btn btn-primary" onClick={() => void draft()}>Draft with Claude</button>)}
          {sample && p.missing.length > 0 && <p className="hint">Uses your own Claude usage. Every draft needs a person to check it.</p>}
          <p role="status">{message}</p>
          {!p.checked && (
            <fieldset className="group">
              <legend>Check this translation</legend>
              {p.missing.length > 0 ? <p>Finish the {p.missing.length} missing or changed {p.missing.length === 1 ? 'line' : 'lines'} first.</p> : (
                <>
                  <Text label="Your name" value={name} onChange={setName} />
                  <Check label={`I read ${LANGUAGES[lang].english} and I’ve checked every line, including the emergency signs`} checked={read} onChange={setRead} />
                  <button type="button" className="btn btn-primary" disabled={!read || !name.trim()}
                    onClick={() => putTranslation({ ...t, checkedBy: { name: name.trim(), date: new Date().toISOString().slice(0, 10) }, updatedAt: new Date().toISOString() })}>
                    Mark as checked
                  </button>
                </>
              )}
            </fieldset>
          )}
          <Check label="Show every line" checked={showAll} onChange={setShowAll} />
          {rows.map(([path, src]) => {
            const entry = Object.hasOwn(t.strings, path) ? t.strings[path] : undefined;
            const stale = !!entry && entry.src !== src;
            return (
              <div className="string" key={path}>
                <p className="src">{src}</p>
                {stale && <p className="hint">The English changed. Parents see English until you update this. Typing here marks it up to date.</p>}
                <textarea lang={lang} dir={LANGUAGES[lang].rtl ? 'rtl' : 'ltr'} rows={Math.min(8, 1 + Math.ceil(src.length / 45))} aria-label={`${LANGUAGES[lang].english} for: ${src.slice(0, 80)}`}
                  value={entry?.text ?? ''} disabled={!!running}
                  onChange={(e) => { kept.current.add(path); putTranslation(setString(getTranslation(m.id, lang) ?? t, path, src, e.target.value)); }} />
                {stale && <button type="button" className="btn btn-small" onClick={() => { kept.current.add(path); putTranslation(setString(t, path, src, entry.text)); }}>Still correct</button>}
              </div>
            );
          })}
          <button type="button" className="btn" disabled={!!running} onClick={() => { dropTranslations(m.id, lang); setMessage(null); }}>Remove {LANGUAGES[lang].english}</button>
        </>
      )}
    </>
  );
}
