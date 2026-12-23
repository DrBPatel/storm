import { useId, useRef, type ReactNode } from 'react';
import type { Module, Status } from '../engine/types';
import { useLanguage } from './language';

/** Paragraphs, "- " bullets, and highlighted clinician gaps. Nothing else. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n\s*\n/).filter((b) => b.trim()).map((block, i) => {
        const parts: ReactNode[] = [];
        let bullets: string[] = [];
        const flush = (k: number) => {
          if (bullets.length) parts.push(<ul key={`u${k}`}>{bullets.map((b, j) => <li key={j}><Marked text={b} /></li>)}</ul>);
          bullets = [];
        };
        block.split('\n').forEach((line, k) => {
          if (/^\s*-\s/.test(line)) return void bullets.push(line.replace(/^\s*-\s/, ''));
          flush(k);
          if (line.trim()) parts.push(<p key={k}><Marked text={line} /></p>);
        });
        flush(-1);
        return <div className="block" key={i}>{parts}</div>;
      })}
    </>
  );
}

export function Marked({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[CLINICIAN TO COMPLETE[^\]]*\])/i).map((part, i) =>
        i % 2 ? <mark className="gap" key={i}>{part}</mark> : part,
      )}
    </>
  );
}

export const STATUS_LABEL: Record<Status, string> = {
  draft: 'Draft',
  reviewed: 'Clinician reviewed',
  published: 'Published',
};

export const StatusChip = ({ status }: { status: Status }) => (
  <span className={`chip chip-${status}`}>{STATUS_LABEL[status]}</span>
);

export function DraftBanner({ module: m }: { module: Module }) {
  const { t } = useLanguage();
  if (m.status === 'published') return null;
  return (
    <p className="draft-banner">
      {m.status === 'draft' ? (
        <><strong>{t('draft')}</strong> {t('draftNote')}</>
      ) : (
        <><strong>NOT PUBLISHED</strong> Reviewed by {m.review?.reviewer}, waiting to be published.</>
      )}
    </p>
  );
}

export function UrgentAdvice({ module: m, heading: H = 'h2' }: { module: Module; heading?: 'h2' | 'h3' | null }) {
  const u = m.urgentCare;
  if (!u) return null;
  return (
    <div className="urgent-card">
      {H && <H>{u.heading}</H>}
      <RichText text={u.intro} />
      <ul>{u.signs.filter((s) => s.trim()).map((s, i) => <li key={i}><Marked text={s} /></li>)}</ul>
      <p className="urgent-action"><Marked text={u.action} /></p>
    </div>
  );
}

/** Opens over the current screen, so nobody loses their place. */
export function UrgentButton({ module: m }: { module: Module }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = useLanguage();
  if (!m.urgentCare) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn-urgent"
        onClick={() => {
          document.querySelectorAll('video').forEach((v) => v.pause());
          ref.current?.showModal();
        }}
      >
        {t('emergency')}
      </button>
      <dialog ref={ref} className="sheet" aria-labelledby={titleId}>
        <h2 id={titleId}>{m.urgentCare.heading}</h2>
        <UrgentAdvice module={m} heading={null} />
        <button type="button" className="btn btn-primary" onClick={() => ref.current?.close()}>{t('close')}</button>
      </dialog>
    </>
  );
}
