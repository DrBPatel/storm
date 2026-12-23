import type { Link, Module, ModuleNode } from './types';

/**
 * The player's whole memory. Score, tags and topics are always derived from
 * `steps`, so going back can never leave a stale score behind.
 */
export interface Session {
  id: string;
  moduleId: string;
  /** null = the path ran out (an unfinished draft). */
  current: Link;
  steps: { nodeId: string; optionId?: string }[];
}

export interface TopicResult {
  topic: string;
  score: number;
  max: number;
}

export interface Results {
  score: number;
  max: number;
  tags: Set<string>;
  topics: TopicResult[];
}

export const findNode = (m: Module, id: Link): ModuleNode | undefined =>
  id === null ? undefined : m.nodes.find((n) => n.id === id);

/** Every outgoing link. `handle` is the option id for questions, otherwise "next". */
export function linksOf(node: ModuleNode): { handle: string; target: Link }[] {
  if (node.type === 'outcome') return [];
  if (node.type === 'question') return node.options.map((o) => ({ handle: o.id, target: o.next }));
  if (node.type === 'topic')
    return [
      ...node.links.map((l) => ({ handle: l.id, target: l.next })),
      ...(node.next !== null || !node.links.length ? [{ handle: 'next', target: node.next }] : []),
    ];
  return [{ handle: 'next', target: node.next }];
}

export function withLink(node: ModuleNode, handle: string, target: Link): ModuleNode {
  if (node.type === 'outcome') return node;
  if (node.type === 'question')
    return { ...node, options: node.options.map((o) => (o.id === handle ? { ...o, next: target } : o)) };
  if (node.type === 'topic' && handle !== 'next')
    return { ...node, links: node.links.map((l) => (l.id === handle ? { ...l, next: target } : l)) };
  return { ...node, next: target };
}

export function start(m: Module, at: string = m.startId): Session {
  return { id: crypto.randomUUID(), moduleId: m.id, current: findNode(m, at)?.id ?? null, steps: [] };
}

function go(m: Module, s: Session, target: Link, optionId?: string): Session {
  if (s.current === null) return s;
  return {
    ...s,
    current: findNode(m, target)?.id ?? null,
    steps: [...s.steps, optionId ? { nodeId: s.current, optionId } : { nodeId: s.current }],
  };
}

export function advance(m: Module, s: Session): Session {
  const node = findNode(m, s.current);
  if (!node || node.type === 'question' || node.type === 'outcome') return s;
  if (node.type === 'topic' && node.next === null && node.links.length) return s;
  return go(m, s, node.next);
}

export function answer(m: Module, s: Session, optionId: string): Session {
  const node = findNode(m, s.current);
  if (node?.type !== 'question' && node?.type !== 'topic') return s;
  const option = (node.type === 'topic' ? node.links : node.options).find((o) => o.id === optionId);
  return option ? go(m, s, option.next, option.id) : s;
}

export function back(s: Session): Session {
  const last = s.steps.at(-1);
  return last ? { ...s, current: last.nodeId, steps: s.steps.slice(0, -1) } : s;
}

export function results(m: Module, s: Session): Results {
  const tags = new Set<string>();
  const topics = new Map<string, TopicResult>();
  const seen = new Set<string>();
  let score = 0;
  let max = 0;
  for (const step of s.steps) {
    const node = findNode(m, step.nodeId);
    if (node?.type !== 'question') continue;
    const option = node.options.find((o) => o.id === step.optionId);
    if (!option) continue;
    option.tags.forEach((t) => t.trim() && tags.add(t.trim()));
    // A question revisited through a loop scores once, on the first answer.
    const best = Math.max(0, ...node.options.map((o) => o.score));
    if (seen.has(node.id) || best === 0) continue;
    seen.add(node.id);
    score += option.score;
    max += best;
    const topic = node.topic?.trim() || node.title;
    const t = topics.get(topic) ?? { topic, score: 0, max: 0 };
    topics.set(topic, { topic, score: t.score + option.score, max: t.max + best });
  }
  return { score, max, tags, topics: [...topics.values()] };
}

/** Distinct nodes the person has been through, in order. */
export function visited(m: Module, s: Session): ModuleNode[] {
  const ids = new Set(s.steps.map((x) => x.nodeId));
  return [...ids].flatMap((id) => findNode(m, id) ?? []);
}

/** Fewest steps from a node to any outcome, or null if there is no way there. */
export function stepsToOutcome(m: Module, from: Link): number | null {
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  let frontier = from === null ? [] : [from];
  const seen = new Set(frontier);
  for (let d = 0; frontier.length; d++) {
    const nextUp: string[] = [];
    for (const id of frontier) {
      const node = byId.get(id);
      if (!node) continue;
      if (node.type === 'outcome') return d;
      for (const { target } of linksOf(node))
        if (target !== null && !seen.has(target)) {
          seen.add(target);
          nextUp.push(target);
        }
    }
    frontier = nextUp;
  }
  return null;
}
