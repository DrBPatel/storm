import type { Module, Review } from './types';
import { blockersFor, validate } from './validate';

type Outcome = { ok: true; module: Module } | { ok: false; reason: string };

/** Content only: moving a node on the canvas must not undo a review. */
function fingerprint(m: Module): string {
  const { status: _s, review: _r, updatedAt: _u, nodes, ...rest } = m;
  return JSON.stringify([rest, nodes.map(({ position: _p, ...n }) => n)]);
}

/** Apply an edit. Changing reviewed content always returns the module to draft. */
export function applyEdit(before: Module, after: Module): Module {
  const updatedAt = new Date().toISOString();
  if (before.status === 'draft') return { ...after, status: 'draft', review: undefined, updatedAt };
  return fingerprint(before) === fingerprint(after)
    ? { ...after, status: before.status, review: before.review }
    : { ...after, status: 'draft', review: undefined, updatedAt };
}

export function markReviewed(m: Module, review: Review): Outcome {
  if (!review.reviewer.trim() || !review.role.trim())
    return { ok: false, reason: 'Enter the reviewer’s name and role.' };
  const n = blockersFor(validate(m), 'reviewed').length;
  if (n) return { ok: false, reason: `Fix ${n} ${n === 1 ? 'issue' : 'issues'} before review.` };
  return { ok: true, module: { ...m, status: 'reviewed', review, updatedAt: new Date().toISOString() } };
}

export function publish(m: Module): Outcome {
  if (m.status !== 'reviewed' || !m.review) return { ok: false, reason: 'A clinician must review this module first.' };
  const n = blockersFor(validate(m), 'published').length;
  if (n) return { ok: false, reason: `Fix ${n} ${n === 1 ? 'issue' : 'issues'} before publishing.` };
  return { ok: true, module: { ...m, status: 'published', updatedAt: new Date().toISOString() } };
}

export const toDraft = (m: Module): Module => ({ ...m, status: 'draft', review: undefined, updatedAt: new Date().toISOString() });
