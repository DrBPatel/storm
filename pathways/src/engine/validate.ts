import { AUDIENCES } from './audiences';
import { linksOf, stepsToOutcome } from './engine';
import type { Figure, Link, Module, ModuleNode, Source } from './types';

export const GAP = '[CLINICIAN TO COMPLETE]';
const GAP_PATTERN = /\[CLINICIAN TO COMPLETE/i;

const WORD = '(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|fifty)';
/** Statistics typed into prose, which would dodge the source rule. */
const STATISTIC = new RegExp(
  `\\d\\s*(?:%|per\\s?cent\\b)|(?:\\b\\d[\\d.,]*|\\b${WORD})\\s+(?:in|out of)\\s+(?:every\\s+|a\\s+)?(?:\\d|${WORD}\\b|hundred\\b|thousand\\b)`,
  'i',
);
const DOSE = /\d\s*(?:mg|mcg|micrograms?|milligrams?|ml|units)\b/i;

export interface Issue {
  code: string;
  message: string;
  nodeId?: string;
  /** The first status this issue prevents. Undefined = advice only. */
  blocks?: 'reviewed' | 'published';
}

const NON_PROSE = new Set(['id', 'type', 'next', 'src', 'captions', 'url', 'citation', 'reviewDate', 'position', 'tags', 'tag', 'question', 'covers', 'also', 'imageIdea']);

/** Every human-readable string in a value. */
export function prose(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(prose);
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => (NON_PROSE.has(k) ? [] : prose(v)));
  return [];
}

export const isBlank = (s: string | undefined) => !s?.trim();
export const filled = (list: string[]) => list.filter((s) => !isBlank(s));

export function isPastDate(value: string, today = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return false;
  // A day of slack so a date entered ahead of UTC is not called "future".
  return d.getTime() <= today.getTime() + 86_400_000;
}

const sourceProblem = (s: Source): string | null =>
  isBlank(s.citation) || GAP_PATTERN.test(s.citation)
    ? 'needs a source'
    : !isPastDate(s.reviewDate)
      ? 'needs a review date that is not in the future'
      : null;

/** Whole numbers, or anything between 0 and 1, which shows as "fewer than 1 in 100". */
export const isValidPer100 = (n: number) =>
  Number.isFinite(n) && n >= 0 && n <= 100 && (Number.isInteger(n) || n < 1);

export function figureProblem(f: Figure): string | null {
  if (f.per100 === null) return 'has no number yet';
  if (!isValidPer100(f.per100)) return 'must be a whole number from 0 to 100, or below 1 for rare events';
  return sourceProblem(f.source);
}

export function validate(m: Module): Issue[] {
  const issues: Issue[] = [];
  const add = (blocks: Issue['blocks'], code: string, message: string, nodeId?: string) =>
    issues.push({ code, message, nodeId, blocks });
  const config = AUDIENCES[m.audience];
  const byId = new Map(m.nodes.map((n) => [n.id, n]));

  if (isBlank(m.title)) add('reviewed', 'title', 'The module needs a title.');
  if (isBlank(m.goal)) add('reviewed', 'goal', 'The module needs a goal.');
  if (isBlank(m.provenance)) add('reviewed', 'provenance', 'Say where the clinical content came from.');
  if (!byId.has(m.startId)) add('reviewed', 'start', 'Choose a first node.');
  if (!m.nodes.some((n) => n.type === 'outcome')) add('reviewed', 'no-outcome', 'Add at least one outcome.');

  if (config.urgentCare) {
    const u = m.urgentCare;
    if (!u || isBlank(u.heading) || isBlank(u.action) || !filled(u.signs).length)
      add('reviewed', 'urgent-care', 'Emergency advice needs a heading, at least one sign and an action.');
  }
  scanProse([m.title, m.goal, m.provenance, m.urgentCare]);

  const reachFrom = (from: Link) => {
    const found = new Set<string>();
    const queue: Link[] = [from];
    while (queue.length) {
      const id = queue.pop()!;
      const node = id === null ? undefined : byId.get(id);
      if (!node || found.has(node.id)) continue;
      found.add(node.id);
      queue.push(...linksOf(node).map((l) => l.target));
    }
    return found;
  };
  const isOpen = (n: ModuleNode) =>
    (n.type === 'question' && !n.options.length) || linksOf(n).some((l) => l.target === null || !byId.has(l.target));
  const reachable = reachFrom(m.startId);

  for (const n of m.nodes) {
    const flag = (blocks: Issue['blocks'], code: string, message: string) => add(blocks, code, message, n.id);
    if (isBlank(n.title)) flag('reviewed', 'node-title', 'This node needs a title.');
    if (!reachable.has(n.id)) flag('reviewed', 'unreachable', 'Unreachable: nothing links here.');

    const links = linksOf(n);
    const open = links.filter((l) => l.target === null || !byId.has(l.target));
    if (n.type === 'question' && !n.options.length) flag('reviewed', 'dead-end', 'Dead end: this question has no answers.');
    else if (open.length)
      flag(
        'reviewed',
        'dead-end',
        n.type === 'question' || (n.type === 'topic' && n.links.length)
          ? `Dead end: ${open.length === 1 ? '1 link leads' : `${open.length} links lead`} nowhere.`
          : 'Dead end: choose what comes next.',
      );
    // A closed loop. If an open link further on explains it, that node is already flagged.
    else if (n.type !== 'outcome' && stepsToOutcome(m, n.id) === null && ![...reachFrom(n.id)].some((id) => isOpen(byId.get(id)!)))
      flag('reviewed', 'dead-end', 'Dead end: this loop never reaches an outcome.');

    checkContent(n, flag);
    const { title, ...rest } = n;
    scanProse([title, rest], n.id);
  }
  return issues;

  function scanProse(value: unknown, nodeId?: string) {
    const text = prose(value);
    const gaps = text.reduce((n, t) => n + t.split(/\[CLINICIAN TO COMPLETE/i).length - 1, 0);
    if (gaps) add('reviewed', 'gap', `${gaps} ${gaps === 1 ? 'gap' : 'gaps'} for a clinician to complete.`, nodeId);
    const stat = text.map((t) => STATISTIC.exec(t)?.[0]).find(Boolean);
    if (stat)
      add('reviewed', 'loose-figure', `“${stat}” is a figure in plain text. Move it to a likelihood, where it carries a source.`, nodeId);
    const dose = text.map((t) => DOSE.exec(t)?.[0]).find(Boolean);
    if (dose) add(undefined, 'dose', `“${dose}” looks like a dose or volume. Check it is meant to be here.`, nodeId);
  }

  function checkContent(n: ModuleNode, flag: (b: Issue['blocks'], c: string, msg: string) => void) {
    switch (n.type) {
      case 'video':
        if (isBlank(n.script)) flag('reviewed', 'no-script', 'This video has no script.');
        if (isBlank(n.src)) flag('published', 'missing-video', 'Missing video: the script card will show instead.');
        else if (isBlank(n.captions)) flag('published', 'no-captions', 'This video has no captions.');
        else if (!n.captions!.trimStart().startsWith('WEBVTT'))
          flag('published', 'bad-captions', 'Captions must be WebVTT text, starting with WEBVTT.');
        break;
      case 'topic':
        if (isBlank(n.body) && !(n.urgent && m.urgentCare)) flag('reviewed', 'empty', 'This page has no text.');
        if (n.links.some((l) => isBlank(l.label))) flag('reviewed', 'empty', 'A link has no text.');
        if (isBlank(n.src)) {
          if (!isBlank(n.question)) flag('published', 'missing-video', 'Missing video: it is on the filming list.');
        } else if (isBlank(n.captions)) flag('published', 'no-captions', 'This video has no captions.');
        else if (!n.captions!.trimStart().startsWith('WEBVTT')) flag('published', 'bad-captions', 'Captions must be WebVTT text, starting with WEBVTT.');
        if (n.image && isBlank(n.image.alt)) flag('reviewed', 'no-alt', 'Describe the picture for people who can’t see it.');
        if (!n.image && !isBlank(n.imageIdea)) flag(undefined, 'no-picture', 'A picture is planned but not added.');
        break;
      case 'info':
        if (isBlank(n.body) && !(n.urgent && m.urgentCare)) flag('reviewed', 'empty', 'This page has no text.');
        break;
      case 'question':
        if (isBlank(n.prompt)) flag('reviewed', 'empty', 'This question has no prompt.');
        if (n.options.length === 1) flag(undefined, 'one-answer', 'Only one answer, so there is no real choice.');
        if (n.options.some((o) => isBlank(o.label))) flag('reviewed', 'empty', 'An answer has no text.');
        if (!config.scored && n.options.some((o) => o.score !== 0))
          flag('reviewed', 'scored-parent', `${config.label} modules are not scored. Set every score to 0.`);
        break;
      case 'riskBenefit':
        if (n.options.length < 2) flag('reviewed', 'one-option', 'Compare at least two options.');
        for (const o of n.options) {
          const name = o.name || 'An option';
          if (isBlank(o.name)) flag('reviewed', 'empty', 'An option has no name.');
          const missing = [
            isBlank(o.summary) && 'what it involves',
            !filled(o.benefits).length && 'benefits',
            !filled(o.risks).length && 'risks',
            !o.likelihoods.length && 'likelihood',
            isBlank(o.ifWeWait) && 'what happens if we wait',
          ].filter(Boolean);
          // Equal weight: no option may be thinner than the others.
          if (missing.length) flag('reviewed', 'unequal', `${name} is missing: ${missing.join(', ')}.`);
          const problem = sourceProblem(o.source);
          if (problem) flag('reviewed', 'no-source', `${name} ${problem}.`);
          for (const f of o.likelihoods) {
            if (isBlank(f.label)) flag('reviewed', 'empty', `A likelihood under ${name} has no label.`);
            const fp = figureProblem(f);
            if (fp) flag('reviewed', 'figure', `Likelihood “${f.label || 'untitled'}” (${name}) ${fp}.`);
          }
        }
        break;
      case 'checklist':
        if (!filled(n.statements).length) flag('reviewed', 'empty', 'This checklist has no items.');
        break;
      case 'outcome':
        for (const s of config.sections)
          if (!(n.sections[s.key] ?? []).some((i) => !isBlank(i.text)))
            flag('reviewed', 'empty-section', `“${s.title}” is empty.`);
        break;
    }
  }
}

export const blockersFor = (issues: Issue[], status: 'reviewed' | 'published') =>
  issues.filter((i) => i.blocks === 'reviewed' || (status === 'published' && i.blocks === 'published'));
