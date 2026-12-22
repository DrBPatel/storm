import { describe, expect, it } from 'vitest';
import { advance, answer, back, results, start, stepsToOutcome, visited } from '../src/engine/engine';
import { mod, outcome, question, video } from './helpers';

const m = mod([
  video('intro', 'q'),
  question('q', [['right', 'q2', 1], ['wrong', 'recap', 0, ['recap']]], 'Topic A'),
  video('recap', 'q'),
  question('q2', [['best', 'end', 2], ['ok', 'end', 1]], 'Topic B'),
  outcome(),
]);

describe('engine', () => {
  it('lets the answer choose the next node, score and tags', () => {
    let s = advance(m, start(m));
    s = answer(m, s, 'wrong');
    expect(s.current).toBe('recap');
    expect([...results(m, s).tags]).toEqual(['recap']);
    expect(results(m, s)).toMatchObject({ score: 0, max: 1 });
  });

  it('scores a looped question once, on the first answer', () => {
    let s = advance(m, start(m));
    s = answer(m, s, 'wrong');
    s = answer(m, advance(m, s), 'right');
    s = answer(m, s, 'ok');
    expect(s.current).toBe('end');
    expect(results(m, s)).toMatchObject({
      score: 1, max: 3,
      topics: [{ topic: 'Topic A', score: 0, max: 1 }, { topic: 'Topic B', score: 1, max: 2 }],
    });
  });

  it('going back removes the score and tags of the undone answer', () => {
    let s = answer(m, advance(m, start(m)), 'wrong');
    s = back(s);
    expect(s.current).toBe('q');
    expect(results(m, s)).toMatchObject({ score: 0, max: 0 });
    expect(results(m, s).tags.size).toBe(0);
  });

  it('ignores moves that do not fit the current node', () => {
    const s = start(m);
    expect(answer(m, s, 'right')).toBe(s);
    const q = advance(m, s);
    expect(advance(m, q)).toBe(q);
    expect(answer(m, q, 'nope')).toBe(q);
    expect(back(s)).toBe(s);
  });

  it('stops safely when a draft path runs out', () => {
    const broken = mod([video('a', 'missing')]);
    const t = advance(broken, start(broken));
    expect(t.current).toBeNull();
    expect(back(t).current).toBe('a');
  });

  it('lists each visited node once and measures distance through loops', () => {
    let s = answer(m, advance(m, start(m)), 'wrong');
    s = answer(m, advance(m, s), 'right');
    expect(visited(m, s).map((n) => n.id)).toEqual(['intro', 'q', 'recap']);
    expect(stepsToOutcome(m, 'intro')).toBe(3);
    expect(stepsToOutcome(mod([video('a', 'b'), video('b', 'a')]), 'a')).toBeNull();
  });
});
