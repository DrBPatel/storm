import { describe, expect, it } from 'vitest';
import { exportModule, importModule, isSafeUrl, readStored } from '../src/engine/io';
import { applyEdit, markReviewed, publish } from '../src/engine/lifecycle';
import type { Module } from '../src/engine/types';
import { mod, outcome, video } from './helpers';

const review = { reviewer: 'Dr Test', role: 'Surgeon', date: '2026-01-01' };
const good = mod([video('a', 'end'), outcome()]);
const reviewed = (): Module => {
  const r = markReviewed(good, review);
  if (!r.ok) throw new Error(r.reason);
  return r.module;
};

describe('status', () => {
  it('moves draft > reviewed > published, in order only', () => {
    expect(publish(good)).toMatchObject({ ok: false });
    expect(publish(reviewed())).toMatchObject({ ok: true, module: { status: 'published', review } });
  });
  it('needs a named reviewer and no blockers', () => {
    expect(markReviewed(good, { ...review, reviewer: ' ' }).ok).toBe(false);
    expect(markReviewed(mod([video('a', null), outcome()]), review).ok).toBe(false);
  });
  it('content edits return to draft; moving a node does not', () => {
    const r = reviewed();
    const moved = { ...r, nodes: r.nodes.map((n) => ({ ...n, position: { x: 9, y: 9 } })) };
    expect(applyEdit(r, moved)).toMatchObject({ status: 'reviewed', review });
    const edited = applyEdit(r, { ...r, title: 'New words' });
    expect(edited.status).toBe('draft');
    expect(edited.review).toBeUndefined();
  });
});

describe('import and export', () => {
  it('round trips', () => {
    const r = importModule(exportModule(good));
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(JSON.parse(exportModule(r.module))).toEqual(JSON.parse(exportModule(good)));
  });
  it('imports always arrive as drafts; our own storage keeps its status', () => {
    const json = exportModule({ ...reviewed(), status: 'published' });
    expect(importModule(json)).toMatchObject({ ok: true, module: { status: 'draft' } });
    expect(readStored(JSON.parse(json))).toMatchObject({ ok: true, module: { status: 'published' } });
  });
  it.each([
    ['{', 'not valid JSON'],
    ['[]', 'object'],
    ['{"schema":2}', 'schema 1'],
    [JSON.stringify({ ...good, audience: 'constructor' }), 'audience'],
    [JSON.stringify({ ...good, nodes: [{ id: 'x', type: 'quiz' }] }), 'unknown type'],
    [JSON.stringify({ ...good, nodes: [good.nodes[0], good.nodes[0]] }), 'two items'],
    [JSON.stringify(mod([video('a', 'end', { src: 'javascript:alert(1)' })])), 'web address'],
  ])('rejects %s with a plain message', (json, message) => {
    const r = importModule(json);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
  it('allows only web and relative addresses', () => {
    for (const u of ['https://a.b/c.mp4', 'videos/a.mp4', '/a.mp4?t=1:2']) expect(isSafeUrl(u)).toBe(true);
    for (const u of ['javascript:x', ' JavaScript:x', 'data:text/html,x', 'java\nscript:x']) expect(isSafeUrl(u)).toBe(false);
  });
});
