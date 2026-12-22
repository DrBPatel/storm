import { describe, expect, it } from 'vitest';
import { BUILTINS, COURSE_ID } from '../src/content';
import { AUDIENCES } from '../src/engine/audiences';
import { linksOf } from '../src/engine/engine';
import { figureProblem, prose, validate } from '../src/engine/validate';

const byId = (id: string) => BUILTINS.find((m) => m.id === id)!;

describe('built-in modules', () => {
  it('has both demos in both versions, plus the course', () => {
    expect(BUILTINS.map((m) => m.id).sort()).toEqual([
      'antenatal-hydronephrosis-gp', 'antenatal-hydronephrosis-parent', COURSE_ID, 'umbilical-hernia-gp', 'umbilical-hernia-parent',
    ]);
  });

  it.each(BUILTINS.map((m) => [m.id, m] as const))('%s is a draft with no structural faults', (_, m) => {
    expect(m.status).toBe('draft');
    const content = ['gap', 'no-source', 'figure', 'missing-video'];
    expect(validate(m).filter((i) => !content.includes(i.code))).toEqual([]);
  });

  it('no clinical module carries a number for a likelihood', () => {
    for (const m of BUILTINS.filter((x) => x.id !== COURSE_ID))
      for (const n of m.nodes)
        if (n.type === 'riskBenefit')
          for (const f of n.options.flatMap((o) => o.likelihoods)) {
            expect(f.per100).toBeNull();
            expect(figureProblem(f)).not.toBeNull();
          }
  });

  it('parent modules never score, tag or branch on symptoms', () => {
    for (const m of BUILTINS.filter((x) => !AUDIENCES[x.audience].scored))
      for (const n of m.nodes)
        if (n.type === 'question') for (const o of n.options) expect([o.score, o.tags]).toEqual([0, []]);
  });
});

it('“urgent care” only ever means the clinic', () => {
  for (const m of BUILTINS)
    for (const t of prose(m)) expect(t.replace(/GP urgent care clinic/g, '')).not.toMatch(/urgent[- ]care/i);
});

describe('umbilical hernia clinical position', () => {
  const parent = byId('umbilical-hernia-parent');
  const text = (id: string) => prose(parent.nodes.find((n) => n.id === id)).join(' ');

  it('leads with the main message', () => expect(text(parent.startId)).toMatch(/Most umbilical hernias don’t need surgery/));
  it('states each group as supplied', () => {
    expect(text('under4')).toContain('watch and wait');
    expect(text('fourfive')).toContain('Not having surgery is a valid outcome');
    expect(text('pain')).toContain('Repair can be offered at any age');
    expect(text('older')).toContain('If you have concerns about the hernia, repair can be offered');
    expect(text('older')).toContain('[CLINICIAN TO COMPLETE: what happens if the family has no concerns');
  });
  it('lists every emergency sign and the action', () => {
    const u = parent.urgentCare!;
    for (const w of ['hard', 'tender', 'discoloured', 'won’t go back in', 'severe pain', 'inconsolable', 'worried', 'vomiting', 'swollen belly']) expect(u.signs.join('|')).toContain(w);
    expect(u.action).toBe('Go to the emergency department now. Don’t wait for an appointment.');
  });
  it('gives the waiting steps in order, and sends emergency signs past them', () => {
    expect(text('pain')).toMatch(/Your GP\n- A GP urgent care clinic\n- The emergency department[\s\S]*skip these steps and go straight to the emergency department:\n- The lump is hard/);
  });
  it('separates mild pain from emergency pain, the same way on every screen', () => {
    expect(text('pain')).toContain('If the pain is mild and the lump goes back in, arrange an appointment with a surgeon');
    for (const sign of parent.urgentCare!.signs) expect(text('pain')).toContain(sign);
    expect(text('pain')).toContain('You know your child.');
    const gp = prose(byId('umbilical-hernia-gp')).join(' ');
    expect(gp).toContain('Tender, unless the pain is mild and the lump goes back in');
    expect(gp).toContain('Inconsolable, despite');
    expect(gp).toContain('Severe pain, because it could be something else that is serious');
  });
  it('follows the requested parent order', () => {
    const order = ['what'];
    for (let id = 'what'; id !== 'end'; ) {
      const node = parent.nodes.find((n) => n.id === id)!;
      id = linksOf(node).at(-1)!.target!;
      order.push(id);
    }
    expect(order).toEqual(['what', 'usual', 'urgent', 'choose', 'compare', 'operation', 'recovery', 'ask', 'matters', 'end']);
  });
});
