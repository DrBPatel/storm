import { AUDIENCES } from './audiences';
import { LANGUAGES, type Translation } from './translate';
import type { AnswerOption, CareOption, Figure, Link, Module, ModuleNode, OutcomeItem, Source } from './types';

type Obj = Record<string, unknown>;
class ParseError extends Error {}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown, at: string): Obj => {
  if (!isObj(v)) throw new ParseError(`${at} should be an object.`);
  return v;
};
const list = (v: unknown, at: string): unknown[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new ParseError(`${at} should be a list.`);
  return v;
};
const str = (v: unknown, at: string, fallback?: string): string => {
  if (v === undefined && fallback !== undefined) return fallback;
  if (typeof v !== 'string') throw new ParseError(`${at} should be text.`);
  return v;
};
const id = (v: unknown, at: string): string => {
  const s = str(v, at);
  if (!s.trim()) throw new ParseError(`${at} is empty.`);
  return s;
};
const strs = (v: unknown, at: string) => list(v, at).map((s, i) => str(s, `${at}[${i}]`));
const link = (v: unknown, at: string): Link => (v === undefined || v === null || v === '' ? null : str(v, at));
const optional = (v: unknown, at: string) => (v === undefined || v === null || v === '' ? undefined : str(v, at));

/** Only web addresses or files served beside the app. Blocks javascript:, data: and friends. */
export const isSafeUrl = (u: string) => /^https?:\/\//i.test(u.trim()) || !/^[^/?#]*:/.test(u.trim());
const url = (v: unknown, at: string) => {
  const u = optional(v, at);
  if (u !== undefined && !isSafeUrl(u)) throw new ParseError(`${at} must be a web address or a relative path.`);
  return u;
};

const unique = <T extends { id: string }>(items: T[], at: string): T[] => {
  const seen = new Set<string>();
  for (const i of items) {
    if (seen.has(i.id)) throw new ParseError(`${at} has two items with the id “${i.id}”.`);
    seen.add(i.id);
  }
  return items;
};

function source(v: unknown, at: string): Source {
  const s = v === undefined ? {} : obj(v, at);
  return {
    citation: str(s.citation, `${at}.citation`, ''),
    url: url(s.url, `${at}.url`),
    reviewDate: str(s.reviewDate, `${at}.reviewDate`, ''),
  };
}

function figure(v: unknown, at: string): Figure {
  const f = obj(v, at);
  if (f.per100 !== undefined && f.per100 !== null && typeof f.per100 !== 'number')
    throw new ParseError(`${at}.per100 should be a number or null.`);
  return {
    id: id(f.id, `${at}.id`),
    label: str(f.label, `${at}.label`, ''),
    per100: f.per100 ?? null,
    source: source(f.source, `${at}.source`),
  };
}

function careOption(v: unknown, at: string): CareOption {
  const o = obj(v, at);
  return {
    id: id(o.id, `${at}.id`),
    name: str(o.name, `${at}.name`, ''),
    summary: str(o.summary, `${at}.summary`, ''),
    benefits: strs(o.benefits, `${at}.benefits`),
    risks: strs(o.risks, `${at}.risks`),
    likelihoods: unique(list(o.likelihoods, `${at}.likelihoods`).map((f, i) => figure(f, `${at}.likelihoods[${i}]`)), at),
    ifWeWait: str(o.ifWeWait, `${at}.ifWeWait`, ''),
    source: source(o.source, `${at}.source`),
  };
}

function answerOption(v: unknown, at: string): AnswerOption {
  const o = obj(v, at);
  const score = o.score ?? 0;
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0)
    throw new ParseError(`${at}.score should be zero or more.`);
  return {
    id: id(o.id, `${at}.id`),
    label: str(o.label, `${at}.label`, ''),
    next: link(o.next, `${at}.next`),
    score,
    tags: strs(o.tags, `${at}.tags`),
    feedback: optional(o.feedback, `${at}.feedback`),
  };
}

function node(v: unknown, at: string, sectionKeys: string[]): ModuleNode {
  const n = obj(v, at);
  const pos = isObj(n.position) ? n.position : undefined;
  const base = {
    id: id(n.id, `${at}.id`),
    title: str(n.title, `${at}.title`, ''),
    ...(Number.isFinite(pos?.x) && Number.isFinite(pos?.y)
      ? { position: { x: pos!.x as number, y: pos!.y as number } }
      : {}),
  };
  const next = () => link(n.next, `${at}.next`);
  switch (n.type) {
    case 'video':
      return {
        ...base,
        type: 'video',
        script: str(n.script, `${at}.script`, ''),
        src: url(n.src, `${at}.src`),
        captions: optional(n.captions, `${at}.captions`),
        next: next(),
      };
    case 'topic': {
      const image = n.image === undefined ? undefined : obj(n.image, `${at}.image`);
      const imageSrc = image && url(image.src, `${at}.image.src`);
      return {
        ...base,
        type: 'topic',
        body: str(n.body, `${at}.body`, ''),
        question: optional(n.question, `${at}.question`),
        covers: optional(n.covers, `${at}.covers`),
        also: n.also === undefined ? undefined : list(n.also, `${at}.also`).map((x, i) => {
          const o = obj(x, `${at}.also[${i}]`);
          if (typeof o.audience !== 'string' || !Object.hasOwn(AUDIENCES, o.audience)) throw new ParseError(`${at}.also[${i}].audience is unknown.`);
          return { audience: o.audience as Module['audience'], question: str(o.question, `${at}.also[${i}].question`) };
        }),
        src: url(n.src, `${at}.src`),
        captions: optional(n.captions, `${at}.captions`),
        image: imageSrc ? { src: imageSrc, alt: str(image.alt, `${at}.image.alt`, ''), caption: optional(image.caption, `${at}.image.caption`) } : undefined,
        imageIdea: optional(n.imageIdea, `${at}.imageIdea`),
        urgent: n.urgent === true || undefined,
        links: unique(list(n.links, `${at}.links`).map((l, i) => {
          const o = obj(l, `${at}.links[${i}]`);
          return { id: id(o.id, `${at}.links[${i}].id`), label: str(o.label, `${at}.links[${i}].label`, ''), next: link(o.next, `${at}.links[${i}].next`) };
        }), at),
        next: next(),
      };
    }
    case 'info':
      return { ...base, type: 'info', body: str(n.body, `${at}.body`, ''), urgent: n.urgent === true || undefined, next: next() };
    case 'question':
      return {
        ...base,
        type: 'question',
        prompt: str(n.prompt, `${at}.prompt`, ''),
        topic: optional(n.topic, `${at}.topic`),
        options: unique(list(n.options, `${at}.options`).map((o, i) => answerOption(o, `${at}.options[${i}]`)), at),
      };
    case 'riskBenefit':
      return {
        ...base,
        type: 'riskBenefit',
        intro: str(n.intro, `${at}.intro`, ''),
        options: unique(list(n.options, `${at}.options`).map((o, i) => careOption(o, `${at}.options[${i}]`)), at),
        next: next(),
      };
    case 'checklist':
      return {
        ...base,
        type: 'checklist',
        prompt: str(n.prompt, `${at}.prompt`, ''),
        statements: strs(n.statements, `${at}.statements`),
        notePrompt: optional(n.notePrompt, `${at}.notePrompt`),
        next: next(),
      };
    case 'outcome': {
      const s = n.sections === undefined ? {} : obj(n.sections, `${at}.sections`);
      const items = (key: string): OutcomeItem[] =>
        list(s[key], `${at}.sections.${key}`).map((x, i) => {
          const o = obj(x, `${at}.sections.${key}[${i}]`);
          return { text: str(o.text, `${at}.sections.${key}[${i}].text`), tag: optional(o.tag, `${at} tag`) };
        });
      return {
        ...base,
        type: 'outcome',
        summary: str(n.summary, `${at}.summary`, ''),
        sections: Object.fromEntries(sectionKeys.map((k) => [k, items(k)])),
      };
    }
    default:
      throw new ParseError(`${at} has an unknown type “${String(n.type)}”.`);
  }
}

function build(v: unknown, trusted: boolean): Module {
  const m = obj(v, 'The file');
  if (m.schema !== 1) throw new ParseError('This is not a Pathways module (schema 1).');
  const audience = m.audience as Module['audience'];
  if (typeof audience !== 'string' || !Object.hasOwn(AUDIENCES, audience))
    throw new ParseError('audience should be parent, gp, trainee or student.');
  const keys = AUDIENCES[audience].sections.map((s) => s.key);
  const u = m.urgentCare === undefined ? undefined : obj(m.urgentCare, 'urgentCare');
  const r = trusted && isObj(m.review) ? m.review : undefined;
  const status = trusted && r && (m.status === 'reviewed' || m.status === 'published') ? m.status : 'draft';
  return {
    schema: 1,
    id: id(m.id, 'id'),
    title: str(m.title, 'title', ''),
    topic: str(m.topic, 'topic', ''),
    audience,
    goal: str(m.goal, 'goal', ''),
    provenance: str(m.provenance, 'provenance', ''),
    status,
    review:
      status !== 'draft' && r
        ? { reviewer: str(r.reviewer, 'review.reviewer'), role: str(r.role, 'review.role'), date: str(r.date, 'review.date') }
        : undefined,
    urgentCare: u && {
      heading: str(u.heading, 'urgentCare.heading', ''),
      intro: str(u.intro, 'urgentCare.intro', ''),
      signs: strs(u.signs, 'urgentCare.signs'),
      action: str(u.action, 'urgentCare.action', ''),
    },
    startId: str(m.startId, 'startId', ''),
    nodes: unique(list(m.nodes, 'nodes').map((n, i) => node(n, `nodes[${i}]`, keys)), 'nodes'),
    updatedAt: str(m.updatedAt, 'updatedAt', new Date().toISOString()),
  };
}

export type ParseResult = { ok: true; module: Module } | { ok: false; error: string };

function attempt(fn: () => Module): ParseResult {
  try {
    return { ok: true, module: fn() };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message };
    if (e instanceof SyntaxError) return { ok: false, error: 'This file is not valid JSON.' };
    throw e;
  }
}

/** Translations travel inside an exported file. A person's check never does. */
function translationsIn(v: unknown, moduleId: string): Translation[] {
  const all = isObj(v) && isObj(v.translations) ? v.translations : {};
  return Object.entries(all).flatMap(([lang, t]) => (Object.hasOwn(LANGUAGES, lang) ? readTranslation({ ...(isObj(t) ? t : {}), moduleId, lang, checkedBy: undefined }) ?? [] : []));
}
export function readTranslation(v: unknown): Translation | null {
  if (!isObj(v) || typeof v.moduleId !== 'string' || typeof v.lang !== 'string' || !isObj(v.strings)) return null;
  const strings = Object.fromEntries(
    Object.entries(v.strings).filter((e): e is [string, { src: string; text: string }] => isObj(e[1]) && typeof e[1].src === 'string' && typeof e[1].text === 'string'),
  );
  const c = v.checkedBy;
  return {
    moduleId: v.moduleId, lang: v.lang, strings,
    checkedBy: isObj(c) && typeof c.name === 'string' && typeof c.date === 'string' ? { name: c.name, date: c.date } : undefined,
    updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : '',
  };
}
export const importTranslations = (text: string, moduleId: string) => translationsIn(JSON.parse(text), moduleId);

/** A file from outside: always comes in as a draft, whatever it claims. */
export const importModule = (text: string) => attempt(() => build(JSON.parse(text), false));
/** Our own saved copy: keeps its review status. */
export const readStored = (value: unknown) => attempt(() => build(value, true));
export const exportModule = (m: Module, translations: Translation[] = []) =>
  JSON.stringify(translations.length ? { ...m, translations: Object.fromEntries(translations.map((t) => [t.lang, t])) } : m, null, 2);
