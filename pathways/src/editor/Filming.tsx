import { useState } from 'react';
import { linkTo } from '../App';
import { AUDIENCES } from '../engine/audiences';
import { coverPoints, FILMING_TIPS, filmingList, interviewText } from '../engine/interview';
import type { TopicNode } from '../engine/types';
import { fileName, saveFile } from '../host';
import { editModule, getModule, useStore } from '../store';
import { StatusChip } from '../ui/common';
import { TopBar } from '../ui/TopBar';
import { CaptionsField, MediaField } from './Media';

/** The interview questions, in order. A clip added here goes straight onto its page. */
export function Filming({ moduleId }: { moduleId: string }) {
  useStore();
  const [message, setMessage] = useState<string | null>(null);
  const m = getModule(moduleId)!;
  const list = filmingList(m);
  const done = list.filter((n) => n.src).length;
  const change = (id: string, patch: Partial<TopicNode>) => {
    // Read the module again: an upload can finish after other edits.
    const now = getModule(moduleId)!;
    const undone = editModule({ ...now, nodes: now.nodes.map((n) => (n.id === id && n.type === 'topic' ? { ...n, ...patch } : n)) });
    if (undone) setMessage('You changed reviewed content, so this module is a draft again.');
  };
  return (
    <>
      <TopBar current="create" />
      <main className="page">
        <h1>Filming list</h1>
        <p className="lead">{m.title}</p>
        <p><StatusChip status={m.status} /> {done} of {list.length} videos added</p>
        {!list.length ? <p>No interview questions yet. Add one to a topic page in the editor.</p> : (
          <>
            <ul>{FILMING_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
            <button type="button" className="btn btn-primary" onClick={() => void saveFile(fileName(`${m.title} interview questions`, 'md'), interviewText(m), 'text/markdown').then(setMessage)}>Save the questions</button>
          </>
        )}
        <a className="btn btn-quiet" href={linkTo('edit', m.id)}>Open in the editor</a>
        <p role="status">{message}</p>
        <ol className="film">
          {list.map((n, i) => (
            <li key={n.id}>
              <span className={`chip ${n.src ? 'chip-done' : 'chip-draft'}`}>{n.src ? 'Added' : 'To film'}</span>
              <h2>{i + 1}. {n.question}</h2>
              <p className="hint">Goes on the page “{n.title}”.</p>
              <ul>{coverPoints(n).map((c) => <li key={c}>{c}</li>)}</ul>
              {!!n.also?.length && (
                <div className="also">
                  <p><strong>While the camera is on</strong></p>
                  <ul>{n.also.map((a, k) => <li key={k}>{AUDIENCES[a.audience].label}: {a.question}</li>)}</ul>
                </div>
              )}
              <MediaField kind="video" label={`Video for “${n.title}”`} value={n.src} onChange={(src) => change(n.id, { src })} />
              {n.src && <CaptionsField value={n.captions} onChange={(captions) => change(n.id, { captions })} />}
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}
