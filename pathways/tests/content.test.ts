import { describe, expect, it } from 'vitest';
import { BUILTINS, COURSE_ID } from '../src/content';
import { AUDIENCES } from '../src/engine/audiences';
import { interviewText } from '../src/engine/interview';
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
    const content = ['gap', 'no-source', 'figure', 'missing-video', 'no-picture'];
    expect(validate(m).filter((i) => !content.includes(i.code))).toEqual([]);
  });

  it('every clinical likelihood stays hidden until a clinician confirms its source', () => {
    for (const m of BUILTINS.filter((x) => x.id !== COURSE_ID))
      for (const n of m.nodes)
        if (n.type === 'riskBenefit')
          for (const f of n.options.flatMap((o) => o.likelihoods)) {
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
  it('starts with the overview, then branches into appointment, surgery and aftercare', () => {
    const links = (id: string) => { const n = parent.nodes.find((x) => x.id === id)!; return n.type === 'topic' ? n.links.map((l) => l.next) : []; };
    expect(parent.startId).toBe('overview');
    expect(links('overview')).toEqual(['appointment', 'surgery', 'aftercare', 'ask']);
    expect(links('appointment')).toEqual(['decide', 'timing', 'look', 'ask']);
    expect(links('timing')).toEqual(['under4', 'fourfive', 'older', 'pain']);
    // Every page returns to the page that links to it.
    for (const n of parent.nodes) if (n.type === 'topic') for (const l of n.links) {
      const child = parent.nodes.find((x) => x.id === l.next)!;
      if (child.type === 'topic' || child.type === 'riskBenefit') expect(child.next).toBe(n.id);
    }
  });
  it('shows the emergency signs on the page about what to look for', () => {
    expect(parent.nodes.find((n) => n.id === 'look')).toMatchObject({ urgent: true });
    expect(text('look')).toContain('go straight to the emergency department');
  });
  it('keeps the interview questions document up to date', async () => {
    await expect(interviewText(parent)).toMatchFileSnapshot('../INTERVIEW.md');
  });
});
