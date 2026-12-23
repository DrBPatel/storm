import { AUDIENCES } from '../engine/audiences';
import { linksOf } from '../engine/engine';
import type { AnswerOption, AudienceId, CareOption, Figure, Link, Module, ModuleNode, NodeType, Source, TopicLink, UrgentCare } from '../engine/types';
import { GAP } from '../engine/validate';

export const NODE_LABEL: Record<NodeType, string> = {
  topic: 'Topic',
  video: 'Video',
  question: 'Question',
  info: 'Info',
  riskBenefit: 'Compare options',
  checklist: 'Checklist',
  outcome: 'Outcome',
};
export const NODE_TYPES = Object.keys(NODE_LABEL) as NodeType[];

export const newId = () => crypto.randomUUID().slice(0, 8);
export const emptySource = (): Source => ({ citation: '', reviewDate: '' });
export const newFigure = (): Figure => ({ id: newId(), label: '', per100: null, source: emptySource() });
export const newAnswer = (label = '', next: Link = null): AnswerOption => ({ id: newId(), label, next, score: 0, tags: [] });
export const newLink = (label = '', next: Link = null): TopicLink => ({ id: newId(), label, next });
export const newCareOption = (name = ''): CareOption => ({
  id: newId(), name, summary: '', benefits: [], risks: [], likelihoods: [newFigure()], ifWeWait: '', source: emptySource(),
});
export const defaultUrgentCare = (): UrgentCare => ({
  heading: 'When to get urgent help', intro: 'Get help now if:', signs: [GAP], action: GAP,
});

export function newNode(type: NodeType, audience: AudienceId, title = `New ${NODE_LABEL[type].toLowerCase()}`): ModuleNode {
  const base = { id: newId(), title };
  switch (type) {
    case 'topic': return { ...base, type, body: '', links: [], next: null };
    case 'video': return { ...base, type, script: '', next: null };
    case 'info': return { ...base, type, body: '', next: null };
    case 'question': return { ...base, type, prompt: '', options: [newAnswer('First answer'), newAnswer('Second answer')] };
    case 'riskBenefit':
      return {
        ...base, type, next: null,
        intro: 'The options are shown in the same way. The order doesn’t mean one is better.',
        options: [newCareOption('Watch and wait'), newCareOption('Operation')],
      };
    case 'checklist':
      return { ...base, type, prompt: 'There are no right answers. Tick anything that matters to you.', statements: [], notePrompt: 'Anything else that matters to you', next: null };
    case 'outcome':
      return { ...base, type, summary: '', sections: Object.fromEntries(AUDIENCES[audience].sections.map((s) => [s.key, []])) };
  }
}

/** Rows by distance from the start; anything unreachable goes in a last row. */
export function autoLayout(m: Module): Module {
  const depth = new Map<string, number>();
  let row = m.nodes.filter((n) => n.id === m.startId);
  for (let d = 0; row.length; d++) {
    row.forEach((n) => depth.set(n.id, d));
    const ids = new Set(row.flatMap((n) => linksOf(n).map((l) => l.target)));
    row = m.nodes.filter((n) => ids.has(n.id) && !depth.has(n.id));
  }
  const last = Math.max(-1, ...depth.values()) + 1;
  const rows = new Map<number, ModuleNode[]>();
  for (const n of m.nodes) {
    const d = depth.get(n.id) ?? last;
    rows.set(d, [...(rows.get(d) ?? []), n]);
  }
  const at = new Map<string, { x: number; y: number }>();
  let y = 0;
  for (const d of [...rows.keys()].sort((a, b) => a - b)) {
    const line = rows.get(d)!;
    line.forEach((n, i) => at.set(n.id, { x: (i - (line.length - 1) / 2) * 260, y }));
    y += 130 + 30 * Math.max(0, ...line.map((n) => (n.type === 'question' ? n.options.length : n.type === 'topic' ? n.links.length : 0)));
  }
  return { ...m, nodes: m.nodes.map((n) => ({ ...n, position: at.get(n.id) })) };
}

export interface WizardPlan {
  title: string;
  topic: string;
  audience: AudienceId;
  goal: string;
  provenance: string;
  outcomes: { title: string; sections: Record<string, string[]> }[];
  prompt: string;
  /** After a branch, return to the choices rather than going to its outcome. */
  loop: boolean;
  compare: boolean;
  matters: boolean;
  branches: { label: string; score: number; outcome: number; script: string }[];
  introScript: string;
  urgentCare: UrgentCare;
}

const lines = (l: string[]) => l.map((s) => s.trim()).filter(Boolean);

/** Turn wizard answers into a complete, playable draft. Blank text becomes a marked gap. */
export function buildFromPlan(p: WizardPlan): Module {
  const config = AUDIENCES[p.audience];
  const text = (s: string) => s.trim() || GAP;
  const node = <T extends NodeType>(type: T, title: string) =>
    newNode(type, p.audience, title) as Extract<ModuleNode, { type: T }>;

  const ends = p.outcomes.map((o, i) => ({
    ...node('outcome', o.title.trim() || `Outcome ${i + 1}`),
    sections: Object.fromEntries(
      config.sections.map((s) => {
        const items = lines(o.sections[s.key] ?? []);
        return [s.key, (items.length ? items : [GAP]).map((t) => ({ text: t }))];
      }),
    ),
  }));
  // Shared closing steps sit in front of every outcome that is used.
  const before: ModuleNode[] = [];
  const entry = ends.map((end) => {
    let next: string = end.id;
    if (p.matters) {
      const c = {
        ...node('checklist', 'What matters to you'), next,
        statements: ['Avoiding an operation if we can', 'Making a decision soon', 'Having more time to decide', 'Understanding the risks', 'Time away from school, childcare or work'],
      };
      before.push(c);
      next = c.id;
    }
    if (p.compare) {
      const c = { ...node('riskBenefit', 'Compare the options'), next };
      c.options = c.options.map((o) => ({ ...o, summary: GAP, benefits: [GAP], risks: [GAP], ifWeWait: GAP }));
      before.push(c);
      next = c.id;
    }
    return next;
  });

  const question = { ...node('question', 'Choose a path'), prompt: text(p.prompt) };
  const videos = p.branches.map((b) => ({
    ...node('video', b.label.trim() || 'Untitled branch'),
    script: text(b.script),
    next: p.loop ? question.id : entry[b.outcome] ?? entry[0],
  }));
  question.options = p.branches.map((b, i) => ({
    ...newAnswer(text(b.label), videos[i].id), score: config.scored ? b.score : 0,
  }));
  if (p.loop) question.options.push(newAnswer('I’ve finished reading', entry[0]));
  const intro = { ...node('video', 'Introduction'), script: text(p.introScript), next: question.id };

  // Looping modules only ever leave through the first outcome, so the rest would be unreachable.
  const used = p.loop ? 1 : ends.length;
  const perEnd = before.length / ends.length;
  return autoLayout({
    schema: 1,
    id: crypto.randomUUID(),
    title: p.title.trim() || 'Untitled module',
    topic: p.topic.trim(),
    audience: p.audience,
    goal: text(p.goal),
    provenance: text(p.provenance),
    status: 'draft',
    ...(config.urgentCare ? { urgentCare: { ...p.urgentCare, signs: lines(p.urgentCare.signs).length ? lines(p.urgentCare.signs) : [GAP], action: text(p.urgentCare.action) } } : {}),
    startId: intro.id,
    nodes: [intro, question, ...videos, ...before.slice(0, used * perEnd), ...ends.slice(0, used)],
    updatedAt: new Date().toISOString(),
  });
}
