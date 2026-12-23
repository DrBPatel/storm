import { describe, expect, it } from 'vitest';
import { BUILTINS } from '../src/content';
import { advance, answer, start } from '../src/engine/engine';
import { exportModule, importModule, importTranslations } from '../src/engine/io';
import { filmingList, interviewText } from '../src/engine/interview';
import { batches, isFaithful, LANGUAGES, offered, progress, setString, sourceStrings, translate, type Translation } from '../src/engine/translate';
import type { Module, TopicNode } from '../src/engine/types';
import { validate } from '../src/engine/validate';

const parent = BUILTINS.find((m) => m.id === 'umbilical-hernia-parent')!;
const patch = (id: string, p: Partial<TopicNode>): Module => ({ ...parent, nodes: parent.nodes.map((n) => (n.id === id && n.type === 'topic' ? { ...n, ...p } : n)) });
const codes = (m: Module, id: string) => validate(m).filter((i) => i.nodeId === id).map((i) => i.code);
const empty = (lang = 'hi'): Translation => ({ moduleId: parent.id, lang, strings: {}, updatedAt: '2026-01-01' });
const full = (m = parent, lang = 'hi') => [...sourceStrings(m)].reduce((t, [p, s]) => setString(t, p, s, `«${s}»`), empty(lang));

describe('topic pages', () => {
  it('goes down a link and back up', () => {
    let s = answer(parent, start(parent), 'aftercare');
    expect(s.current).toBe('aftercare');
    s = advance(parent, s);
    expect(s.current).toBe('overview');
    expect(advance(parent, s)).toBe(s);
  });
  it('asks for a video only when a question is planned, then for captions', () => {
    expect(codes(parent, 'wound')).toContain('missing-video');
    expect(codes(parent, 'under4')).not.toContain('missing-video');
    expect(codes(patch('wound', { src: '/_blob/x' }), 'wound')).toContain('no-captions');
    expect(codes(patch('wound', { src: '/_blob/x', captions: 'WEBVTT\n' }), 'wound')).not.toContain('no-captions');
  });
  it('blocks review for a picture with no description', () => {
    expect(codes(patch('wound', { image: { src: 'a.png', alt: '' } }), 'wound')).toContain('no-alt');
  });
  it('survives export and import, and refuses unsafe links', () => {
    const r = importModule(exportModule(parent));
    expect(r.ok && r.module.nodes).toEqual(JSON.parse(JSON.stringify(parent.nodes)));
    expect(importModule(exportModule(patch('wound', { image: { src: 'javascript:alert(1)', alt: 'x' } }))).ok).toBe(false);
  });
  it('lists every interview question, never showing them as parent text', () => {
    const text = interviewText(parent);
    for (const n of filmingList(parent)) expect(text).toContain(n.question);
    expect([...sourceStrings(parent).values()]).not.toContain(filmingList(parent)[0].question);
  });
});

describe('translations', () => {
  it('translates content, buttons and emergency advice', () => {
    const { module: m, ui } = translate(parent, full());
    expect(m.urgentCare!.signs.every((s) => s.startsWith('«'))).toBe(true);
    expect(ui.emergency).toBe('«Emergency signs»');
    expect(m.nodes.map((n) => n.id)).toEqual(parent.nodes.map((n) => n.id));
  });
  it('goes back to English for any line whose English changed', () => {
    const edited: Module = { ...parent, urgentCare: { ...parent.urgentCare!, action: 'New advice' } };
    expect(translate(edited, full()).module.urgentCare!.action).toBe('New advice');
    expect(progress(edited, { ...full(), checkedBy: { name: 'A', date: '2026-01-01' } }).checked).toBe(false);
  });
  it('offers only checked languages once published', () => {
    const published: Module = { ...parent, status: 'published' };
    expect(offered(parent, [full()])).toHaveLength(1);
    expect(offered(parent, [empty()])).toHaveLength(0);
    expect(offered(published, [full()])).toHaveLength(0);
    expect(offered(published, [{ ...full(), checkedBy: { name: 'A', date: '2026-01-01' } }])).toHaveLength(1);
  });
  it('undoes a check when any line is edited', () => {
    expect(setString({ ...full(), checkedBy: { name: 'A', date: '2026-01-01' } }, 'm.title', 'x', 'y').checkedBy).toBeUndefined();
  });
  it('rejects a draft that changes a number or a clinician gap', () => {
    expect(isFaithful('Under 4 years', '4 वर्ष से कम')).toBe(true);
    expect(isFaithful('Under 4 years', '5 वर्ष से कम')).toBe(false);
    expect(isFaithful('See [CLINICIAN TO COMPLETE: x]', 'देखें')).toBe(false);
    expect(isFaithful('{n} in 100', '100 में से {n}')).toBe(true);
    expect(isFaithful('Hello', ' ')).toBe(false);
  });
  it('batches every line once', () => {
    const all = [...sourceStrings(parent)];
    expect(batches(all).flat()).toEqual(all);
  });
  it('travels in an export, but never as checked', () => {
    const json = exportModule(parent, [{ ...full(), checkedBy: { name: 'A', date: '2026-01-01' } }]);
    expect(importModule(json).ok).toBe(true);
    const [t] = importTranslations(json, 'copy');
    expect(t).toMatchObject({ moduleId: 'copy', lang: 'hi', checkedBy: undefined });
    expect(Object.keys(t.strings)).toHaveLength(sourceStrings(parent).size);
  });
  it('uses valid language codes', () => { for (const l of Object.keys(LANGUAGES)) expect(() => new Intl.Locale(l)).not.toThrow(); });
});
