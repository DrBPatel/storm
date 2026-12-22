import { describe, expect, it } from 'vitest';
import type { CareOption, Module, RiskBenefitNode } from '../src/engine/types';
import { blockersFor, figureProblem, validate } from '../src/engine/validate';
import { goodSource, mod, outcome, question, video } from './helpers';

const codes = (m: Module, nodeId?: string) =>
  validate(m).filter((i) => !nodeId || i.nodeId === nodeId).map((i) => i.code);

const option = (id: string, over: Partial<CareOption> = {}): CareOption => ({
  id, name: id, summary: 'S', benefits: ['B'], risks: ['R'], ifWeWait: 'W', source: goodSource,
  likelihoods: [{ id: 'f', label: 'L', per100: 5, source: goodSource }], ...over,
});
const compare = (...options: CareOption[]): RiskBenefitNode => ({
  id: 'rb', type: 'riskBenefit', title: 'Compare', intro: '', options, next: 'end',
});

describe('graph checks', () => {
  it('passes a complete module', () => expect(validate(mod([video('a', 'end'), outcome()]))).toEqual([]));

  it('flags dead ends: no link, broken link, unanswered option and closed loops', () => {
    expect(codes(mod([video('a', null), outcome()]), 'a')).toContain('dead-end');
    expect(codes(mod([video('a', 'gone'), outcome()]), 'a')).toContain('dead-end');
    expect(codes(mod([question('a', [['x', 'end', 0], ['y', null, 0]]), outcome()]), 'a')).toContain('dead-end');
    expect(codes(mod([question('a', []), outcome()]), 'a')).toContain('dead-end');
    expect(codes(mod([video('a', 'b'), video('b', 'a'), outcome()]), 'a')).toContain('dead-end');
  });

  it('blames only the node with the missing link, not everything before it', () => {
    const issues = validate(mod([video('a', 'b'), video('b', null), outcome()]));
    expect(issues.filter((i) => i.code === 'dead-end').map((i) => i.nodeId)).toEqual(['b']);
  });

  it('allows a loop that has a way out', () => {
    const m = mod([question('hub', [['read', 'v', 0], ['done', 'end', 0]]), video('v', 'hub'), outcome()]);
    expect(codes(m)).toEqual([]);
  });

  it('flags unreachable nodes and missing starts', () => {
    expect(codes(mod([video('a', 'end'), video('lost', 'end'), outcome()]), 'lost')).toEqual(['unreachable']);
    expect(codes(mod([video('a', 'end'), outcome()], { startId: 'zzz' }))).toContain('start');
  });
});

describe('publishing checks', () => {
  it('missing videos and captions block publishing, not review', () => {
    const m = mod([video('a', 'b', { src: undefined }), video('b', 'end', { captions: undefined }), outcome()]);
    expect(codes(m)).toEqual(['missing-video', 'no-captions']);
    expect(blockersFor(validate(m), 'reviewed')).toHaveLength(0);
    expect(blockersFor(validate(m), 'published')).toHaveLength(2);
  });

  it('counts every gap, not every field', () => {
    const script = '[CLINICIAN TO COMPLETE: a] and [CLINICIAN TO COMPLETE: b]';
    expect(validate(mod([video('a', 'end', { script }), outcome()]))[0].message).toMatch(/^2 gaps/);
  });

  it('finds clinical gaps anywhere, including urgent-care advice', () => {
    expect(codes(mod([video('a', 'end', { script: 'x [CLINICIAN TO COMPLETE: dose]' }), outcome()]))).toContain('gap');
    const parent = mod([video('a', 'end'), outcome('end', { nextSteps: [{ text: 'n' }], questions: [{ text: 'q' }] })], {
      audience: 'parent', urgentCare: { heading: 'H', intro: '', signs: ['[CLINICIAN TO COMPLETE]'], action: 'A' },
    });
    expect(codes(parent)).toEqual(['gap']);
    expect(codes({ ...parent, urgentCare: undefined })).toEqual(['urgent-care']);
  });

  it.each(['5% of children', 'about 5 in 100', '1 in every 20', 'one in five', '3 out of 10', '12 per cent'])(
    'flags the loose figure “%s”', (script) => {
      expect(codes(mod([video('a', 'end', { script }), outcome()]))).toContain('loose-figure');
    });

  it.each(['Under 4 years', '4 to 5 years', 'Open one of the demos', 'Shown as X in 100', 'Step 2 in the wizard'])(
    'does not flag “%s”', (script) => {
      expect(codes(mod([video('a', 'end', { script }), outcome()]))).toEqual([]);
    });

  it('parent answers cannot carry a score', () => {
    const m = mod([question('q', [['a', 'end', 1], ['b', 'end', 0]]), outcome('end', { nextSteps: [{ text: 'n' }], questions: [{ text: 'q' }] })], {
      audience: 'parent', urgentCare: { heading: 'H', intro: '', signs: ['s'], action: 'A' },
    });
    expect(codes(m)).toEqual(['scored-parent']);
  });
});

describe('risk-benefit checks', () => {
  it('passes balanced, sourced options', () =>
    expect(validate(mod([compare(option('a'), option('b')), outcome()]))).toEqual([]));

  it('every figure needs a number, a source and a past review date', () => {
    const f = { id: 'f', label: 'L', per100: 5, source: goodSource };
    expect(figureProblem(f)).toBeNull();
    expect(figureProblem({ ...f, per100: 0.1 })).toBeNull();
    expect(figureProblem({ ...f, per100: null })).toMatch(/no number/);
    for (const per100 of [-1, 101, 5.5, NaN]) expect(figureProblem({ ...f, per100 })).toMatch(/whole number/);
    expect(figureProblem({ ...f, source: { citation: ' ', reviewDate: '2026-01-01' } })).toMatch(/source/);
    for (const reviewDate of ['', '2026-02-31', '2999-01-01', 'soon'])
      expect(figureProblem({ ...f, source: { citation: 'S', reviewDate } })).toMatch(/review date/);
  });

  it('an unsourced figure blocks review and publishing', () => {
    const bad = option('b', { likelihoods: [{ id: 'f', label: 'L', per100: 5, source: { citation: '', reviewDate: '' } }] });
    const issues = validate(mod([compare(option('a'), bad), outcome()]));
    expect(issues.map((i) => i.code)).toEqual(['figure']);
    expect(blockersFor(issues, 'published')).toHaveLength(1);
  });

  it('flags one-sided comparisons', () => {
    expect(codes(mod([compare(option('a')), outcome()]))).toContain('one-option');
    expect(codes(mod([compare(option('a'), option('b', { risks: [' '] })), outcome()]))).toContain('unequal');
  });
});
