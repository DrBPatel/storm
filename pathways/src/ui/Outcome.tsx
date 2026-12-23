import { useEffect, useState } from 'react';
import { AUDIENCES } from '../engine/audiences';
import { results, visited, type Session } from '../engine/engine';
import type { Responses } from '../engine/session-data';
import type { ChecklistNode, Module, OutcomeNode, RiskBenefitNode } from '../engine/types';
import { fileName, isHosted, printableHtml, saveFile } from '../host';
import { saveRecord } from '../store';
import { Marked, RichText, UrgentAdvice } from './common';
import { useLanguage } from './language';
import { RiskBenefit } from './RiskBenefit';
import { LANGUAGES } from '../engine/translate';
import { filled } from '../engine/validate';

interface Props {
  module: Module;
  node: OutcomeNode;
  session: Session;
  responses: Responses;
  onTick: (key: string, item: string) => void;
  onNote: (key: string, text: string) => void;
  isPreview: boolean;
}

const today = (lang: string) => new Date().toLocaleDateString(lang === 'en' ? undefined : lang, { dateStyle: 'long' });

export function Outcome(p: Props) {
  const { module: m, node, session, responses, isPreview } = p;
  const { t, lang, source } = useLanguage();
  const [problem, setProblem] = useState<string | null>(null);
  const config = AUDIENCES[m.audience];
  const r = results(m, session);
  const gaps = r.topics.filter((t) => t.score < t.max);
  const strong = r.topics.filter((t) => t.score >= t.max);
  const keepsRecord = config.results.includes('record');

  useEffect(() => {
    if (keepsRecord && !isPreview)
      saveRecord({
        id: session.id, moduleId: m.id, moduleTitle: (source ?? m).title, score: r.score, max: r.max, completedAt: new Date().toISOString(),
      });
    // Once per completed session. The record is keyed by session id, so a repeat visit replaces it.
  }, [session.id]);

  return (
    <>
      <RichText text={node.summary} />
      {config.results.map((kind) => {
        switch (kind) {
          case 'score':
            return (
              <section key={kind} className="panel">
                <h2>{t('score')}</h2>
                <p className="big">{t('outOf', { score: r.score, max: r.max })}</p>
                <p className="hint">{t('scoreHint')}</p>
              </section>
            );
          case 'readiness':
            return (
              <section key={kind} className="panel">
                <h2>{t('readiness')}</h2>
                <p>{t(!r.topics.length ? 'noAnswers' : gaps.length ? 'closeGaps' : 'noGaps')}</p>
                <TopicList topics={gaps} />
              </section>
            );
          case 'mastery':
            return (
              <section key={kind} className="panel">
                <h2>{t('toReview')}</h2>
                {gaps.length ? <TopicList topics={gaps} /> : <p>{t('allRight')}</p>}
                {strong.length > 0 && <><h2>{t('mastered')}</h2><TopicList topics={strong} /></>}
              </section>
            );
          case 'record':
            return (
              <section key={kind} className="panel">
                <h2>{t('record')}</h2>
                <p><strong>{m.title}</strong><br />{t('completed', { date: today(lang) })}<br />{t(isPreview ? 'recordPreview' : 'recordSaved')}</p>
                <p className="hint">{t('notCpd')}</p>
              </section>
            );
          case 'summary':
            return <Summary key={kind} {...p} />;
        }
      })}
      {config.sections.map((s) => {
        const english = source?.nodes.find((n): n is OutcomeNode => n.id === node.id && n.type === 'outcome')?.sections[s.key];
        const items = (node.sections[s.key] ?? []).map((i, k) => ({ ...i, key: english?.[k]?.text ?? i.text })).filter((i) => i.text.trim() && (!i.tag?.trim() || r.tags.has(i.tag.trim())));
        if (!items.length) return null;
        return (
          <section key={s.key} className="panel">
            <h2>{t(`section.${s.key}`)}</h2>
            {s.mode === 'list' && <ul>{items.map((i, k) => <li key={k}><Marked text={i.text} /></li>)}</ul>}
            {s.mode === 'tick' && <Ticks items={items.map((i) => ({ key: i.key, label: i.text }))} ticked={responses.ticks[s.key] ?? []} onTick={(k) => p.onTick(s.key, k)} />}
            {s.mode === 'write' && (
              <>
                {items.map((i, k) => <Note key={k} label={i.text} value={responses.notes[`${s.key}.${k}`] ?? ''} onChange={(v) => p.onNote(`${s.key}.${k}`, v)} />)}
                <p className="hint no-print">{t('reflectionHint')}</p>
              </>
            )}
          </section>
        );
      })}
      {config.results.includes('summary') && <PrintAppendix {...p} />}
      {isHosted ? (
        <div className="no-print">
          <button type="button" className="btn btn-primary" onClick={() => void saveFile(fileName(m.title, 'html'), printableHtml(node.title, lang, LANGUAGES[lang]?.rtl ? 'rtl' : 'ltr'), 'text/html').then(setProblem)}>{t('saveCopy')}</button>
          <p role="status">{problem}</p>
        </div>
      ) : (
        <button type="button" className="btn btn-primary no-print" onClick={() => window.print()}>{t('print')}</button>
      )}
    </>
  );
}

/** Paper only: the comparison they saw, and the urgent advice that is one tap away on screen. */
function PrintAppendix({ module: m, session }: Props) {
  const { t, lang } = useLanguage();
  const compared = visited(m, session).filter((n): n is RiskBenefitNode => n.type === 'riskBenefit');
  return (
    <div className="print-only">
      <UrgentAdvice module={m} />
      {compared.map((n) => <section key={n.id} className="panel"><h2>{n.title}</h2><RichText text={n.intro} /><RiskBenefit node={n} /></section>)}
      <p>{m.title}. {t('printed', { date: today(lang) })} {m.provenance}</p>
    </div>
  );
}

function TopicList({ topics }: { topics: { topic: string; score: number; max: number }[] }) {
  const { t } = useLanguage();
  return topics.length ? <ul>{topics.map((x) => <li key={x.topic}>{x.topic}: {t('outOf', { score: x.score, max: x.max })}</li>)}</ul> : null;
}

/** What the family read, ticked and wrote. It reports their choices and draws no conclusions. */
function Summary({ module: m, session, responses }: Props) {
  const { t, lang } = useLanguage();
  const items = useTickItems();
  const seen = visited(m, session);
  const read = seen.filter((n) => n.type === 'video' || n.type === 'topic' || n.type === 'info' || n.type === 'riskBenefit');
  const lists = seen.filter((n): n is ChecklistNode => n.type === 'checklist');
  return (
    <>
      {lists.map((n) => {
        const ticked = responses.ticks[n.id] ?? [];
        const ticks = items(n).filter((i) => ticked.includes(i.key));
        const note = responses.notes[n.id]?.trim();
        return (
          <section key={n.id} className="panel">
            <h2>{n.title}</h2>
            {ticks.length > 0 && <ul>{ticks.map((i) => <li key={i.key}>{i.label}{lang !== 'en' && i.label !== i.key && <span className="in-english" lang="en" dir="ltr">{i.key}</span>}</li>)}</ul>}
            {note && <p className="note">{note}</p>}
            {!ticks.length && !note && <p>{t('nothing')}</p>}
          </section>
        );
      })}
      <section className="panel">
        <h2>{t('whatYouRead')}</h2>
        {read.length ? <ul>{read.map((n) => <li key={n.id}>{n.title}</li>)}</ul> : <p>{t('nothingYet')}</p>}
      </section>
    </>
  );
}

export interface TickItem { key: string; label: string }

/** Pairs each translated item with its English, which is what gets stored. */
export function useTickItems() {
  const { source } = useLanguage();
  return (n: ChecklistNode): TickItem[] => {
    const english = source?.nodes.find((x): x is ChecklistNode => x.id === n.id && x.type === 'checklist');
    return filled(n.statements).map((label, i) => ({ key: english ? filled(english.statements)[i] : label, label }));
  };
}

export function Ticks({ items, ticked, onTick }: { items: TickItem[]; ticked: string[]; onTick: (item: string) => void }) {
  return (
    <ul className="ticks">
      {items.map((i) => (
        <li key={i.key}>
          <label><input type="checkbox" checked={ticked.includes(i.key)} onChange={() => onTick(i.key)} /><span><Marked text={i.label} /></span></label>
        </li>
      ))}
    </ul>
  );
}

export function Note({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) {
  const { t } = useLanguage();
  return (
    <div className="field">
      <label>{label}<textarea className="no-print" rows={3} value={value} onChange={(e) => onChange(e.target.value)} /></label>
      <p className="print-only note">{value || t('leftBlank')}</p>
    </div>
  );
}
