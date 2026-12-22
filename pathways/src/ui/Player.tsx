import { useEffect, useRef, useState } from 'react';
import { AUDIENCES } from '../engine/audiences';
import { advance, answer, back, findNode, start, stepsToOutcome, type Session } from '../engine/engine';
import { noResponses, type Responses } from '../engine/session-data';
import type { AnswerOption, Module, ModuleNode, QuestionNode } from '../engine/types';
import { filled } from '../engine/validate';
import { DraftBanner, RichText, UrgentAdvice, UrgentButton } from './common';
import { Note, Outcome, Ticks } from './Outcome';
import { RiskBenefit } from './RiskBenefit';
import { VideoCard } from './VideoCard';

interface Props {
  module: Module;
  onExit: () => void;
  /** Editor preview: start at any node, save nothing. */
  previewFrom?: string;
}

interface Saved {
  version: string;
  session: Session;
  ticks: Responses['ticks'];
}

const key = (m: Module) => `pathways.play.${m.id}`;

/** Phones drop background tabs, so keep the place for this tab only. Typed notes are left out on purpose. */
function restore(m: Module): Saved | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(key(m)) ?? 'null') as Saved | null;
    return s?.version === m.updatedAt && findNode(m, s.session.current) ? s : null;
  } catch {
    return null;
  }
}

export function Player({ module: m, onExit, previewFrom }: Props) {
  const isPreview = previewFrom !== undefined;
  const config = AUDIENCES[m.audience];
  const [saved] = useState(() => (isPreview ? null : restore(m)));
  const [session, setSession] = useState<Session | null>(
    () => saved?.session ?? (previewFrom ? start(m, previewFrom) : null),
  );
  const [responses, setResponses] = useState<Responses>(() => ({ ...noResponses(), ticks: saved?.ticks ?? {} }));
  const [picked, setPicked] = useState<AnswerOption | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const node = session ? findNode(m, session.current) : undefined;

  useEffect(() => {
    document.title = `${node?.title ?? m.title} | Pathways`;
    // Move screen-reader and keyboard users to the new screen, but not on first load.
    if (moved.current) {
      window.scrollTo(0, 0);
      headingRef.current?.closest('.overlay')?.scrollTo(0, 0);
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [session?.current, session?.steps.length, node?.title, m.title]);

  useEffect(() => {
    if (isPreview) return;
    try {
      if (session) sessionStorage.setItem(key(m), JSON.stringify({ version: m.updatedAt, session, ticks: responses.ticks } satisfies Saved));
      else sessionStorage.removeItem(key(m));
    } catch {
      /* Losing the resume point is harmless. */
    }
  }, [session, responses.ticks, isPreview, m]);

  const move = (s: Session | null) => {
    moved.current = true;
    setPicked(null);
    setSession(s);
  };
  const restart = () => {
    setResponses(noResponses());
    move(start(m, previewFrom));
  };
  const tick = (k: string, item: string) =>
    setResponses((r) => {
      const now = r.ticks[k] ?? [];
      return { ...r, ticks: { ...r.ticks, [k]: now.includes(item) ? now.filter((t) => t !== item) : [...now, item] } };
    });
  const note = (k: string, text: string) => setResponses((r) => ({ ...r, notes: { ...r.notes, [k]: text } }));

  const choose = (o: AnswerOption) => {
    if (config.scored && o.feedback) setPicked(o);
    else move(answer(m, session!, o.id));
  };

  const done = session?.steps.length ?? 0;
  const left = session ? stepsToOutcome(m, session.current) : null;
  const canContinue = node && node.type !== 'outcome' && (node.type !== 'question' || picked);

  return (
    <div className="player">
      <header className="player-bar">
        <button type="button" className="btn btn-quiet" onClick={onExit}>{isPreview ? 'Close preview' : 'Exit'}</button>
        <UrgentButton module={m} />
        {session && (
          <div className="progress" aria-hidden="true"><span style={{ width: `${left === null ? 0 : (100 * done) / Math.max(1, done + left)}%` }} /></div>
        )}
      </header>
      <DraftBanner module={m} />
      <main className="stage">
        {!session ? (
          <>
            <p className="eyebrow">For {config.label === 'GP' ? 'GPs' : `${config.label.toLowerCase()}s`}</p>
            <h1 ref={headingRef} tabIndex={-1}>{m.title}</h1>
            <p className="lead">{m.goal}</p>
            <p>{config.notice}</p>
            {m.provenance && <p className="hint">{m.provenance}</p>}
          </>
        ) : !node ? (
          <>
            <h1 ref={headingRef} tabIndex={-1}>This path isn’t finished</h1>
            <p>The author hasn’t chosen what comes next. Go back and try another choice.</p>
          </>
        ) : (
          <>
            <h1 ref={headingRef} tabIndex={-1}>{node.title}</h1>
            <NodeBody
              module={m} node={node} session={session} responses={responses} picked={picked}
              onChoose={choose} onTick={tick} onNote={note} isPreview={isPreview}
            />
          </>
        )}
      </main>
      <nav className="player-nav" aria-label="Module steps">
        {!session ? (
          <button type="button" className="btn btn-primary" onClick={() => move(start(m))}>Start</button>
        ) : (
          <>
            <button type="button" className="btn" disabled={isPreview && !done} onClick={() => (picked ? setPicked(null) : move(done ? back(session) : null))}>Back</button>
            {canContinue && (
              <button type="button" className="btn btn-primary" onClick={() => move(picked ? answer(m, session, picked.id) : advance(m, session))}>Continue</button>
            )}
            {node?.type === 'outcome' && <button type="button" className="btn" onClick={restart}>Start again</button>}
          </>
        )}
      </nav>
    </div>
  );
}

interface BodyProps {
  module: Module;
  node: ModuleNode;
  session: Session;
  responses: Responses;
  picked: AnswerOption | null;
  onChoose: (o: AnswerOption) => void;
  onTick: (key: string, item: string) => void;
  onNote: (key: string, text: string) => void;
  isPreview: boolean;
}

function NodeBody(p: BodyProps) {
  const { node, module: m, responses } = p;
  switch (node.type) {
    case 'video':
      return <VideoCard key={node.id} node={node} />;
    case 'info':
      return <>{node.urgent && <UrgentAdvice module={m} />}<RichText text={node.body} /></>;
    case 'question':
      return <Question {...p} node={node} />;
    case 'riskBenefit':
      return <><RichText text={node.intro} /><RiskBenefit node={node} /></>;
    case 'checklist':
      return (
        <>
          <RichText text={node.prompt} />
          <Ticks items={filled(node.statements)} ticked={responses.ticks[node.id] ?? []} onTick={(t) => p.onTick(node.id, t)} />
          {node.notePrompt && (
            <>
              <Note label={node.notePrompt} value={responses.notes[node.id] ?? ''} onChange={(t) => p.onNote(node.id, t)} />
              <p className="hint">Don’t enter names or medical details. Notes aren’t saved: they go when you close or refresh this page.</p>
            </>
          )}
        </>
      );
    case 'outcome':
      return <Outcome module={m} node={node} session={p.session} responses={responses} onTick={p.onTick} onNote={p.onNote} isPreview={p.isPreview} />;
  }
}

function Question({ module: m, node, session, picked, onChoose }: BodyProps & { node: QuestionNode }) {
  const scored = AUDIENCES[m.audience].scored;
  const chosenBefore = new Set(session.steps.filter((s) => s.nodeId === node.id).map((s) => s.optionId));
  const best = Math.max(0, ...node.options.map((o) => o.score));
  return (
    <>
      <RichText text={node.prompt} />
      <ul className="answers">
        {node.options.map((o) => (
          <li key={o.id}>
            <button type="button" className="answer" aria-pressed={picked ? picked.id === o.id : undefined} disabled={picked !== null && picked.id !== o.id} onClick={() => onChoose(o)}>
              <span>{o.label || 'Untitled answer'}</span>
              {!scored && chosenBefore.has(o.id) && <span className="was-read">Read</span>}
            </button>
          </li>
        ))}
      </ul>
      <div role="status">
        {picked?.feedback && (
          <div className={`feedback ${best > 0 && picked.score === best ? 'feedback-best' : ''}`}><RichText text={picked.feedback} /></div>
        )}
      </div>
    </>
  );
}
