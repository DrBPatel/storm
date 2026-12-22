import { useEffect, useRef, useState } from 'react';
import { go, linkTo } from '../App';
import { AUDIENCES, AUDIENCE_IDS } from '../engine/audiences';
import { putModule } from '../store';
import { TopBar } from '../ui/TopBar';
import { buildFromPlan, defaultUrgentCare, type WizardPlan } from './factory';
import { Check, Group, Lines, Num, Pick, Text } from './fields';

const STEPS = ['Audience', 'Goal', 'Outcomes', 'Branches', 'Scripts'] as const;
const branch = () => ({ label: '', score: 0, outcome: 0, script: '' });
const BLANK: WizardPlan = {
  title: '', topic: '', audience: 'parent', goal: '', provenance: '',
  outcomes: [{ title: 'Your summary', sections: {} }],
  prompt: 'Which topic would you like to read about?', loop: true, compare: false, matters: true,
  branches: [branch(), branch()], introScript: '', urgentCare: defaultUrgentCare(),
};

export function Wizard() {
  const [p, setP] = useState(BLANK);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const config = AUDIENCES[p.audience];
  const set = (patch: Partial<WizardPlan>) => setP({ ...p, ...patch });

  useEffect(() => {
    if (first.current) return void (first.current = false);
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [step]);

  const problem = () => {
    if (step === 0 && !p.title.trim()) return 'Give the module a title.';
    if (step === 1 && !p.goal.trim()) return 'Say what people should be able to do afterwards.';
    if (step === 3 && p.branches.some((b) => !b.label.trim())) return 'Name every branch, or remove the empty ones.';
    if (step === 3 && config.scored && !p.branches.some((b) => b.score > 0)) return 'Give at least one answer a score above 0.';
    return null;
  };
  const next = () => {
    const e = problem();
    setError(e);
    if (e) return;
    if (step < STEPS.length - 1) return setStep(step + 1);
    const m = buildFromPlan(p);
    putModule(m);
    go(linkTo('edit', m.id));
  };
  const setBranch = (i: number, patch: Partial<WizardPlan['branches'][number]>) =>
    set({ branches: p.branches.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  return (
    <>
      <TopBar current="create" />
      <main className="page">
        <ol className="wizard-steps" aria-label="Progress">
          {STEPS.map((s, i) => <li key={s} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : ''}>{s}</li>)}
        </ol>
        <form onSubmit={(e) => { e.preventDefault(); next(); }} noValidate>
          <h1 ref={heading} tabIndex={-1}>
            {['Who is this module for?', 'What should they be able to do afterwards?', 'What do they leave with?', 'What choices do they make?', 'What does each video say?'][step]}
          </h1>

          {step === 0 && (
            <>
              <fieldset className="cards">
                <legend className="sr-only">Audience</legend>
                {AUDIENCE_IDS.map((a) => (
                  <label key={a}>
                    <input type="radio" name="audience" checked={p.audience === a}
                      onChange={() => {
                        const c = AUDIENCES[a];
                        set({
                          audience: a, loop: !c.scored, matters: c.urgentCare,
                          prompt: c.scored ? '' : BLANK.prompt,
                          outcomes: [{ title: c.scored ? 'Your result' : 'Your summary', sections: {} }],
                        });
                      }} />
                    <span><strong>{AUDIENCES[a].label}</strong>{AUDIENCES[a].goalLabel}</span>
                  </label>
                ))}
              </fieldset>
              <Text label="Module title" value={p.title} onChange={(title) => set({ title })} />
              <Text label="Topic" value={p.topic} onChange={(topic) => set({ topic })} hint="The condition or operation. Versions for other audiences can share it." />
            </>
          )}

          {step === 1 && (
            <>
              <Text label="Goal" rows={3} value={p.goal} onChange={(goal) => set({ goal })} hint={`For example: ${config.goalExample}`} />
              <Text label="Where does the content come from?" rows={2} value={p.provenance} onChange={(provenance) => set({ provenance })} hint="A clinician’s name, or a guideline. You can add this later." />
            </>
          )}

          {step === 2 && (
            <>
              <p>{config.label} modules end with: {config.goalLabel.toLowerCase()}. Leave a box empty to mark it for a clinician.</p>
              {p.outcomes.map((o, i) => {
                const setOutcome = (patch: Partial<typeof o>) => set({ outcomes: p.outcomes.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <Group key={i} title={`Outcome ${i + 1}`}
                    onRemove={p.outcomes.length > 1 ? () => set({
                      outcomes: p.outcomes.filter((_, j) => j !== i),
                      branches: p.branches.map((b) => ({ ...b, outcome: b.outcome === i ? 0 : b.outcome > i ? b.outcome - 1 : b.outcome })),
                    }) : undefined}>
                    <Text label="Title" value={o.title} onChange={(title) => setOutcome({ title })} />
                    {config.sections.map((s) => (
                      <Lines key={s.key} label={s.title} hint={`${s.hint}. One per line.`} value={o.sections[s.key] ?? []}
                        onChange={(v) => setOutcome({ sections: { ...o.sections, [s.key]: v } })} />
                    ))}
                  </Group>
                );
              })}
              {!p.loop && <button type="button" className="btn" onClick={() => set({ outcomes: [...p.outcomes, { title: '', sections: {} }] })}>Add another outcome</button>}
            </>
          )}

          {step === 3 && (
            <>
              <p>{config.branchHint}</p>
              <Text label="Question or prompt" rows={2} value={p.prompt} onChange={(prompt) => set({ prompt })} />
              {p.branches.map((b, i) => (
                <Group key={i} title={`Branch ${i + 1}`} onRemove={p.branches.length > 2 ? () => set({ branches: p.branches.filter((_, j) => j !== i) }) : undefined}>
                  <Text label={config.scored ? 'Answer' : 'Topic to read'} value={b.label} onChange={(label) => setBranch(i, { label })} />
                  {config.scored && <Num label="Score" value={b.score} onChange={(v) => setBranch(i, { score: Math.max(0, v ?? 0) })} />}
                  {!p.loop && p.outcomes.length > 1 && (
                    <Pick label="Ends at" value={String(b.outcome)} onChange={(v) => setBranch(i, { outcome: Number(v) })}
                      options={p.outcomes.map((o, k) => ({ value: String(k), label: o.title || `Outcome ${k + 1}` }))} />
                  )}
                </Group>
              ))}
              <button type="button" className="btn" onClick={() => set({ branches: [...p.branches, branch()] })}>Add branch</button>
              {p.outcomes.length === 1 && <Check label="Let people come back and choose again" checked={p.loop} onChange={(loop) => set({ loop })} />}
              <Check label="Add a side-by-side comparison of options" checked={p.compare} onChange={(compare) => set({ compare })} />
              <Check label="Add a “What matters to you” checklist" checked={p.matters} onChange={(matters) => set({ matters })} />
            </>
          )}

          {step === 4 && (
            <>
              <p>Leave a script empty to mark it [CLINICIAN TO COMPLETE]. Never guess a clinical fact, figure or dose.</p>
              <Text label="Introduction" rows={4} value={p.introScript} onChange={(introScript) => set({ introScript })} />
              {p.branches.map((b, i) => <Text key={i} label={b.label} rows={4} value={b.script} onChange={(script) => setBranch(i, { script })} />)}
              {config.urgentCare && (
                <fieldset className="group">
                  <legend>Emergency advice</legend>
                  <p className="hint">One tap away on every screen of this module.</p>
                  <Lines label="Signs" value={p.urgentCare.signs} onChange={(signs) => set({ urgentCare: { ...p.urgentCare, signs } })} />
                  <Text label="What to do" rows={2} value={p.urgentCare.action} onChange={(action) => set({ urgentCare: { ...p.urgentCare, action } })} />
                </fieldset>
              )}
            </>
          )}

          {error && <p className="notice notice-bad" role="alert">{error}</p>}
          <div className="row wizard-nav">
            {step > 0 ? <button type="button" className="btn" onClick={() => { setError(null); setStep(step - 1); }}>Back</button> : <a className="btn" href="#create">Cancel</a>}
            <button type="submit" className="btn btn-primary">{step === STEPS.length - 1 ? 'Create draft' : 'Continue'}</button>
          </div>
        </form>
      </main>
    </>
  );
}
