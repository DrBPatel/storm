import { Fragment, type ReactNode } from 'react';
import { figureProblem, filled } from '../engine/validate';
import type { CareOption, Figure, RiskBenefitNode, Source } from '../engine/types';
import type { StringKey } from '../engine/strings';
import { Marked, RichText } from './common';
import { useLanguage } from './language';

const GAP = '[CLINICIAN TO COMPLETE]';

type T = ReturnType<typeof useLanguage>['t'];
const per100Text = (n: number, t: T) => (n > 0 && n < 1 ? t('under1') : t('per100', { n }));

/** 100 circles. Filled and outlined, so it reads without colour and in print. */
export function IconArray({ value, label }: { value: number; label: string }) {
  const { t } = useLanguage();
  return (
    <svg className="icons" viewBox="0 0 100 100" role="img" aria-label={`${label}: ${per100Text(value, t)}`}>
      {Array.from({ length: 100 }, (_, i) => (
        <circle key={i} cx={(i % 10) * 10 + 5} cy={Math.floor(i / 10) * 10 + 5} r="3.6" className={i < Math.floor(value) ? 'on' : 'off'} />
      ))}
    </svg>
  );
}

function SourceLine({ source: s }: { source: Source }) {
  const { t } = useLanguage();
  if (!s.citation.trim()) return <p className="source">{t('source')}: <Marked text={GAP} /></p>;
  return (
    <p className="source">
      {t('source')}: {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.citation}</a> : <Marked text={s.citation} />}
      <br />
      {t('reviewed')}: {s.reviewDate || <Marked text={GAP} />}
    </p>
  );
}

function Likelihood({ figure: f }: { figure: Figure }) {
  const { t } = useLanguage();
  // A figure that fails any check is withheld. An empty grid would read as "0 in 100".
  const problem = figureProblem(f);
  return (
    <div className="likelihood">
      <p><strong><Marked text={f.label} /></strong></p>
      {f.per100 === null || problem ? (
        <div className="no-figure"><Marked text={GAP} /><span>{t(f.per100 === null ? 'noFigure' : 'figureUnchecked')}</span></div>
      ) : (
        <>
          <IconArray value={f.per100} label={f.label} />
          <p className="per100">{per100Text(f.per100, t)}</p>
        </>
      )}
      <SourceLine source={f.source} />
    </div>
  );
}

const bullets = (items: string[]) => {
  const list = filled(items);
  return list.length ? <ul>{list.map((t, i) => <li key={i}><Marked text={t} /></li>)}</ul> : <Marked text={GAP} />;
};
const text = (t: string) => (t.trim() ? <RichText text={t} /> : <Marked text={GAP} />);

const ROWS: [StringKey, (o: CareOption) => ReactNode][] = [
  ['involves', (o) => text(o.summary)],
  ['benefits', (o) => bullets(o.benefits)],
  ['risks', (o) => bullets(o.risks)],
  ['likely', (o) => (o.likelihoods.length ? o.likelihoods.map((f) => <Likelihood key={f.id} figure={f} />) : <Marked text={GAP} />)],
  ['wait', (o) => text(o.ifWeWait)],
  ['source', (o) => <SourceLine source={o.source} />],
];

/** A real table: same columns, same rows, same styling for every option. */
export function RiskBenefit({ node }: { node: RiskBenefitNode }) {
  const { t } = useLanguage();
  const n = node.options.length;
  return (
    <div className="compare-scroll" tabIndex={n > 2 ? 0 : undefined} role={n > 2 ? 'group' : undefined} aria-label={n > 2 ? node.title : undefined}>
      <table className="compare" style={{ minWidth: n > 2 ? `${n * 10}rem` : undefined }}>
        <caption className="sr-only">{node.title}</caption>
        <thead>
          <tr>{node.options.map((o) => <th key={o.id} scope="col" style={{ width: `${100 / n}%` }}>{o.name || 'Unnamed option'}</th>)}</tr>
        </thead>
        <tbody>
          {ROWS.map(([title, render]) => (
            <Fragment key={title}>
              <tr className="row-title"><th colSpan={n} scope="colgroup">{t(title)}</th></tr>
              <tr>{node.options.map((o) => <td key={o.id}>{render(o)}</td>)}</tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
