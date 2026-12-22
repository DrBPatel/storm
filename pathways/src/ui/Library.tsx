import { useState } from 'react';
import { AUDIENCES, AUDIENCE_IDS } from '../engine/audiences';
import type { AudienceId } from '../engine/types';
import { COURSE_ID } from '../content';
import { useStore } from '../store';
import { linkTo } from '../App';
import { StatusChip, UrgentButton } from './common';
import { TopBar } from './TopBar';

export function Library() {
  const { modules, records } = useStore();
  const [filter, setFilter] = useState<AudienceId | 'all'>('all');
  const shown = modules.filter((m) => m.id !== COURSE_ID && (filter === 'all' || m.audience === filter));
  const topics = [...new Set(shown.map((m) => m.topic || 'Other'))];
  return (
    <>
      <TopBar current="modules" />
      <main className="page">
        <h1>Choose a module</h1>
        <fieldset className="pills">
          <legend>Who is it for?</legend>
          {(['all', ...AUDIENCE_IDS] as const).map((a) => (
            <label key={a}>
              <input type="radio" name="audience" checked={filter === a} onChange={() => setFilter(a)} />
              <span>{a === 'all' ? 'Everyone' : AUDIENCES[a].label}</span>
            </label>
          ))}
        </fieldset>
        {!topics.length && <p>No modules for this audience yet. <a href="#create">Make one</a>.</p>}
        {topics.map((t) => (
          <section key={t}>
            <h2>{t}</h2>
            <ul className="module-list">
              {shown.filter((m) => (m.topic || 'Other') === t).map((m) => (
                <li key={m.id} className="module-row">
                  <div>
                    <h3><a href={linkTo('play', m.id)}>{m.title || 'Untitled module'}</a></h3>
                    <p>{m.goal}</p>
                    <p className="meta"><span className="chip">{AUDIENCES[m.audience].label}</span> <StatusChip status={m.status} /></p>
                  </div>
                  <UrgentButton module={m} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {records.length > 0 && (
          <section>
            <h2>Your completion records</h2>
            <ul>{records.map((r) => <li key={r.id}>{r.moduleTitle}: {r.score} out of {r.max}, {new Date(r.completedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</li>)}</ul>
            <p className="hint">Saved in this browser only. These are not CPD certificates.</p>
          </section>
        )}
      </main>
    </>
  );
}
