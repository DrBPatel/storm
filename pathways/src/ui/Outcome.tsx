import { useEffect, useState } from 'react';
import { AUDIENCES } from '../engine/audiences';
import { results, visited, type Session } from '../engine/engine';
import type { Responses } from '../engine/session-data';
import type { ChecklistNode, Module, OutcomeNode, RiskBenefitNode } from '../engine/types';
import { fileName, isHosted, printableHtml, saveFile } from '../host';
import { saveRecord } from '../store';
import { Marked, RichText, UrgentAdvice } from './common';
import { RiskBenefit } from './RiskBenefit';

interface Props {
  module: Module;
  node: OutcomeNode;
  session: Session;
  responses: Responses;
  onTick: (key: string, item: string) => void;
  onNote: (key: string, text: string) => void;
  isPreview: boolean;
}

const today = () => new Date().toLocaleDateString(undefined, { dateStyle: 'long' });

export function Outcome(p: Props) {
  const { module: m, node, session, responses, isPreview } = p;
  const [problem, setProblem] = useState<string | null>(null);
  const config = AUDIENCES[m.audience];
  const r = results(m, session);
  const gaps = r.topics.filter((t) => t.score < t.max);
  const strong = r.topics.filter((t) => t.score >= t.max);
  const keepsRecord = config.results.includes('record');

  useEffect(() => {
    if (keepsRecord && !isPreview)
      saveRecord({
        id: session.id, moduleId: m.id, moduleTitle: m.title, score: r.score, max: r.max, completedAt: new Date().toISOString(),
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
                <h2>Your score</h2>
                <p className="big">{r.score} out of {r.max}</p>
                <p className="hint">Only the questions you saw count. Your first answer is the one scored.</p>
              </section>
            );
          case 'readiness':
            return (
              <section key={kind} className="panel">
                <h2>Case readiness</h2>
                <p>{!r.topics.length ? 'No questions answered yet.' : gaps.length ? 'Close these gaps before the case:' : 'No gaps found in this module. Talk through the case with your supervisor.'}</p>
                <TopicList topics={gaps} />
              </section>
            );
          case 'mastery':
            return (
              <section key={kind} className="panel">
                <h2>Topics to review</h2>
                {gaps.length ? <TopicList topics={gaps} /> : <p>None. You got every question right first time.</p>}
                {strong.length > 0 && <><h2>Mastered</h2><TopicList topics={strong} /></>}
              </section>
            );
          case 'record':
            return (
              <section key={kind} className="panel">
                <h2>Completion record</h2>
                <p><strong>{m.title}</strong><br />Completed {today()}<br />{isPreview ? 'Preview only. Nothing was saved.' : 'Saved in this browser.'}</p>
                <p className="hint">This is not a CPD certificate.</p>
              </section>
            );
          case 'summary':
            return <Summary key={kind} {...p} />;
        }
      })}
      {config.sections.map((s) => {
        const items = (node.sections[s.key] ?? []).filter((i) => i.text.trim() && (!i.tag?.trim() || r.tags.has(i.tag.trim())));
        if (!items.length) return null;
        return (
          <section key={s.key} className="panel">
            <h2>{s.title}</h2>
            {s.mode === 'list' && <ul>{items.map((i, k) => <li key={k}><Marked text={i.text} /></li>)}</ul>}
            {s.mode === 'tick' && <Ticks items={items.map((i) => i.text)} ticked={responses.ticks[s.key] ?? []} onTick={(t) => p.onTick(s.key, t)} />}
            {s.mode === 'write' && (
              <>
                {items.map((i, k) => <Note key={k} label={i.text} value={responses.notes[`${s.key}.${k}`] ?? ''} onChange={(t) => p.onNote(`${s.key}.${k}`, t)} />)}
                <p className="hint no-print">Your reflection isn’t saved. Print it if you want to keep it.</p>
              </>
            )}
          </section>
        );
      })}
      {config.results.includes('summary') && <PrintAppendix {...p} />}
      {isHosted ? (
        <div className="no-print">
          <button type="button" className="btn btn-primary" onClick={() => void saveFile(fileName(m.title, 'html'), printableHtml(node.title), 'text/html').then(setProblem)}>Save a copy to print</button>
          <p role="status">{problem}</p>
        </div>
      ) : (
        <button type="button" className="btn btn-primary no-print" onClick={() => window.print()}>Print or save as PDF</button>
      )}
    </>
  );
}

/** Paper only: the comparison they saw, and the urgent advice that is one tap away on screen. */
function PrintAppendix({ module: m, session }: Props) {
  const compared = visited(m, session).filter((n): n is RiskBenefitNode => n.type === 'riskBenefit');
  return (
    <div className="print-only">
      <UrgentAdvice module={m} />
      {compared.map((n) => <section key={n.id} className="panel"><h2>{n.title}</h2><RichText text={n.intro} /><RiskBenefit node={n} /></section>)}
      <p>{m.title}. Printed {today()}. {m.provenance}</p>
    </div>
  );
}

function TopicList({ topics }: { topics: { topic: string; score: number; max: number }[] }) {
  return topics.length ? <ul>{topics.map((t) => <li key={t.topic}>{t.topic}: {t.score} out of {t.max}</li>)}</ul> : null;
}

/** What the family read, ticked and wrote. It reports their choices and draws no conclusions. */
function Summary({ module: m, session, responses }: Props) {
  const seen = visited(m, session);
  const read = seen.filter((n) => n.type === 'video' || n.type === 'info' || n.type === 'riskBenefit');
  const lists = seen.filter((n): n is ChecklistNode => n.type === 'checklist');
  return (
    <>
      {lists.map((n) => {
        const ticks = responses.ticks[n.id] ?? [];
        const note = responses.notes[n.id]?.trim();
        return (
          <section key={n.id} className="panel">
            <h2>{n.title}</h2>
            {ticks.length > 0 && <ul>{ticks.map((t) => <li key={t}>{t}</li>)}</ul>}
            {note && <p className="note">{note}</p>}
            {!ticks.length && !note && <p>Nothing chosen.</p>}
          </section>
        );
      })}
      <section className="panel">
        <h2>What you read</h2>
        {read.length ? <ul>{read.map((n) => <li key={n.id}>{n.title}</li>)}</ul> : <p>Nothing yet.</p>}
      </section>
    </>
  );
}

export function Ticks({ items, ticked, onTick }: { items: string[]; ticked: string[]; onTick: (item: string) => void }) {
  return (
    <ul className="ticks">
      {items.map((t) => (
        <li key={t}>
          <label><input type="checkbox" checked={ticked.includes(t)} onChange={() => onTick(t)} /><span><Marked text={t} /></span></label>
        </li>
      ))}
    </ul>
  );
}

export function Note({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) {
  return (
    <div className="field">
      <label>{label}<textarea className="no-print" rows={3} value={value} onChange={(e) => onChange(e.target.value)} /></label>
      <p className="print-only note">{value || '(left blank)'}</p>
    </div>
  );
}
