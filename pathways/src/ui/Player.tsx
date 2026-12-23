import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AUDIENCES } from '../engine/audiences';
import { advance, answer, back, findNode, start, stepsToOutcome, type Session } from '../engine/engine';
import { noResponses, type Responses } from '../engine/session-data';
import { LANGUAGES, offered, progress, translate } from '../engine/translate';
import type { AnswerOption, Module, ModuleNode, QuestionNode, TopicNode } from '../engine/types';
import { useTranslations } from '../translations';
import { DraftBanner, RichText, UrgentAdvice, UrgentButton } from './common';
import { LanguageContext, useLanguage } from './language';
import { Note, Outcome, Ticks, useTickItems } from './Outcome';
import { RiskBenefit } from './RiskBenefit';
import { TopicMedia, VideoCard } from './VideoCard';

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

const LANG = 'pathways.language';

/** Picks the language, then plays the module in it. Changing language never loses your place. */
export function Player(p: Props) {
  const { all } = useTranslations();
  const [wanted, setWanted] = useState(() => { try { return localStorage.getItem(LANG) ?? 'en'; } catch { return 'en'; } });
  const choices = useMemo(() => offered(p.module, all), [p.module, all]);
  const chosen = choices.find((t) => t.lang === wanted);
  const { module, ui } = useMemo(() => translate(p.module, chosen), [p.module, chosen]);
  const lang = chosen?.lang ?? 'en';
  const language = useMemo(() => ({ lang, ui, source: p.module }), [lang, ui, p.module]);
  const choose = (l: string) => {
    setWanted(l);
    try { localStorage.setItem(LANG, l); } catch { /* The choice just won't be remembered. */ }
  };
  return (
    <LanguageContext value={language}>
      <div className="player" lang={lang} dir={LANGUAGES[lang]?.rtl ? 'rtl' : 'ltr'}>
        <Screens {...p} module={module}
          unchecked={!!chosen && !progress(p.module, chosen).checked}
          picker={choices.length > 0 && (
            <select className="language" aria-label={ui.language} value={lang} onChange={(e) => choose(e.target.value)}>
              <option value="en" lang="en">English</option>
              {choices.map((t) => <option key={t.lang} value={t.lang} lang={t.lang}>{LANGUAGES[t.lang].name}</option>)}
            </select>
          )} />
      </div>
    </LanguageContext>
  );
}

function Screens({ module: m, onExit, previewFrom, picker, unchecked }: Props & { picker: ReactNode; unchecked: boolean }) {
  const { t } = useLanguage();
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
      return { ...r, ticks: { ...r.ticks, [k]: now.includes(item) ? now.filter((x) => x !== item) : [...now, item] } };
    });
  const note = (k: string, text: string) => setResponses((r) => ({ ...r, notes: { ...r.notes, [k]: text } }));

  const choose = (o: AnswerOption | TopicNode['links'][number]) => {
    if (config.scored && 'feedback' in o && o.feedback) setPicked(o);
    else move(answer(m, session!, o.id));
  };

  const done = session?.steps.length ?? 0;
  const left = session ? stepsToOutcome(m, session.current) : null;
  const canContinue = node && node.type !== 'outcome' && (node.type !== 'question' || picked) && !(node.type === 'topic' && node.next === null && node.links.length);
  // Pages under a topic return to it by name. That replaces Back, which would do nearly the same thing.
  const parent = node && 'next' in node ? findNode(m, node.next) : undefined;
  const up = parent?.type === 'topic' && session!.steps.some((s) => s.nodeId === parent.id) ? parent : undefined;
  const isTop = node?.type === 'topic' && !canContinue && done > 0;

  return (
    <>
      <header className="player-bar">
        <button type="button" className="btn btn-quiet" onClick={onExit}>{isPreview ? 'Close preview' : t('exit')}</button>
        {picker}
        <UrgentButton module={m} />
        {session && node?.type !== 'topic' && (
          <div className="progress" aria-hidden="true"><span style={{ width: `${left === null ? 0 : (100 * done) / Math.max(1, done + left)}%` }} /></div>
        )}
      </header>
      <DraftBanner module={m} />
      {unchecked && <p className="draft-banner unchecked">{t('uncheckedTranslation')} <span lang="en" dir="ltr">Translation not checked.</span></p>}
      <main className="stage">
        {!session ? (
          <>
            <p className="eyebrow">{t('forAudience')}</p>
            <h1 ref={headingRef} tabIndex={-1}>{m.title}</h1>
            <p className="lead">{m.goal}</p>
            <p>{t('notice')}</p>
            {m.provenance && <p className="hint">{m.provenance}</p>}
          </>
        ) : !node ? (
          <>
            <h1 ref={headingRef} tabIndex={-1}>{t('unfinished')}</h1>
            <p>{t('unfinishedNote')}</p>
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
      {!isTop && <nav className="player-nav" aria-label="Module steps">
        {!session ? (
          <button type="button" className="btn btn-primary" onClick={() => move(start(m))}>{t('start')}</button>
        ) : (
          <>
            {!up && !isTop && <button type="button" className="btn" disabled={isPreview && !done} onClick={() => (picked ? setPicked(null) : move(done ? back(session) : null))}>{t('back')}</button>}
            {canContinue && (
              <button type="button" className="btn btn-primary" onClick={() => move(picked ? answer(m, session, picked.id) : advance(m, session))}>{up ? t('backTo', { title: up.title }) : t('continue')}</button>
            )}
            {node?.type === 'outcome' && <button type="button" className="btn" onClick={restart}>{t('startAgain')}</button>}
          </>
        )}
      </nav>}
    </>
  );
}

interface BodyProps {
  module: Module;
  node: ModuleNode;
  session: Session;
  responses: Responses;
  picked: AnswerOption | null;
  onChoose: (o: AnswerOption | TopicNode['links'][number]) => void;
  onTick: (key: string, item: string) => void;
  onNote: (key: string, text: string) => void;
  isPreview: boolean;
}

function NodeBody(p: BodyProps) {
  const { node, module: m, responses } = p;
  const { t } = useLanguage();
  const items = useTickItems();
  switch (node.type) {
    case 'video':
      return <VideoCard key={node.id} node={node} />;
    case 'info':
      return <>{node.urgent && <UrgentAdvice module={m} />}<RichText text={node.body} /></>;
    case 'topic':
      return (
        <>
          {node.urgent && <UrgentAdvice module={m} />}
          <TopicMedia key={node.id} node={node} module={m} />
          <RichText text={node.body} />
          {node.links.length > 0 && <nav aria-labelledby="deeper"><h2 id="deeper">{t('deeper')}</h2><Choices {...p} node={node} options={node.links} /></nav>}
        </>
      );
    case 'question':
      return <Question {...p} node={node} />;
    case 'riskBenefit':
      return <><RichText text={node.intro} /><RiskBenefit node={node} /></>;
    case 'checklist':
      return (
        <>
          <RichText text={node.prompt} />
          <Ticks items={items(node)} ticked={responses.ticks[node.id] ?? []} onTick={(k) => p.onTick(node.id, k)} />
          {node.notePrompt && (
            <>
              <Note label={node.notePrompt} value={responses.notes[node.id] ?? ''} onChange={(v) => p.onNote(node.id, v)} />
              <p className="hint">{t('notesHint')}</p>
            </>
          )}
        </>
      );
    case 'outcome':
      return <Outcome module={m} node={node} session={p.session} responses={responses} onTick={p.onTick} onNote={p.onNote} isPreview={p.isPreview} />;
  }
}

function Choices({ module: m, node, session, picked, onChoose, options }: BodyProps & { node: QuestionNode | TopicNode; options: (AnswerOption | TopicNode['links'][number])[] }) {
  const { t } = useLanguage();
  const scored = AUDIENCES[m.audience].scored && node.type === 'question';
  const chosenBefore = new Set(session.steps.filter((s) => s.nodeId === node.id).map((s) => s.optionId));
  return (
    <ul className="answers">
      {options.map((o) => (
        <li key={o.id}>
          <button type="button" className="answer" aria-pressed={picked ? picked.id === o.id : undefined} disabled={picked !== null && picked.id !== o.id} onClick={() => onChoose(o)}>
            <span>{o.label || 'Untitled'}</span>
            {!scored && chosenBefore.has(o.id) && <span className="was-read">{t('read')}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Question(p: BodyProps & { node: QuestionNode }) {
  const { node, picked } = p;
  const best = Math.max(0, ...node.options.map((o) => o.score));
  return (
    <>
      <RichText text={node.prompt} />
      <Choices {...p} options={node.options} />
      <div role="status">
        {picked?.feedback && (
          <div className={`feedback ${best > 0 && picked.score === best ? 'feedback-best' : ''}`}><RichText text={picked.feedback} /></div>
        )}
      </div>
    </>
  );
}
