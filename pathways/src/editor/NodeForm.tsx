import { AUDIENCES, AUDIENCE_IDS } from '../engine/audiences';
import { isSafeUrl } from '../engine/io';
import type { AudienceId, CareOption, Link, Module, ModuleNode, OutcomeItem, Source } from '../engine/types';
import { NODE_LABEL, newAnswer, newCareOption, newFigure, newLink } from './factory';
import { Check, Group, Lines, Num, Pick, Text } from './fields';
import { CaptionsField, MediaField } from './Media';

type Patch = (n: ModuleNode) => void;

const replace = <T,>(list: T[], i: number, item: T) => list.map((x, j) => (j === i ? item : x));
const without = <T,>(list: T[], i: number) => list.filter((_, j) => j !== i);
const urlHint = (u: string | undefined, usual: string) =>
  u && !isSafeUrl(u) ? 'Use a web address starting with https://, or a file name.' : usual;

function NextPick({ module: m, self, value, onChange, label = 'What comes next' }: { module: Module; self: string; value: Link; onChange: (v: Link) => void; label?: string }) {
  return (
    <Pick label={label} value={value ?? ''} empty="Not linked yet" onChange={(v) => onChange(v || null)}
      options={m.nodes.filter((n) => n.id !== self).map((n) => ({ value: n.id, label: `${n.title || 'Untitled'} (${NODE_LABEL[n.type]})` }))} />
  );
}

function SourceFields({ value, onChange }: { value: Source; onChange: (s: Source) => void }) {
  return (
    <>
      <Text label="Source" value={value.citation} onChange={(citation) => onChange({ ...value, citation })} hint="Citation or guideline name" />
      <Text label="Source link (optional)" type="url" value={value.url} onChange={(url) => onChange({ ...value, url: url || undefined })} hint={urlHint(value.url, 'Starts with https://')} />
      <Text label="Date reviewed" type="date" value={value.reviewDate} onChange={(reviewDate) => onChange({ ...value, reviewDate })} hint="When someone last checked this source" />
    </>
  );
}

function CareOptionFields({ o, onChange, onRemove, index }: { o: CareOption; onChange: (o: CareOption) => void; onRemove?: () => void; index: number }) {
  return (
    <Group title={`Option ${index + 1}`} onRemove={onRemove}>
      <Text label="Name" value={o.name} onChange={(name) => onChange({ ...o, name })} />
      <Text label="What it involves" rows={3} value={o.summary} onChange={(summary) => onChange({ ...o, summary })} />
      <Lines label="Benefits" value={o.benefits} onChange={(benefits) => onChange({ ...o, benefits })} />
      <Lines label="Risks" value={o.risks} onChange={(risks) => onChange({ ...o, risks })} />
      {o.likelihoods.map((f, i) => (
        <Group key={f.id} title={`Likelihood ${i + 1}`} onRemove={() => onChange({ ...o, likelihoods: without(o.likelihoods, i) })}>
          <Text label="What might happen" value={f.label} onChange={(label) => onChange({ ...o, likelihoods: replace(o.likelihoods, i, { ...f, label }) })} />
          <Num label="How many in 100" step="any" value={f.per100} onChange={(per100) => onChange({ ...o, likelihoods: replace(o.likelihoods, i, { ...f, per100 }) })}
            hint="A whole number. Below 1 shows as “Fewer than 1 in 100”. Leave empty if you don’t have it." />
          <SourceFields value={f.source} onChange={(source) => onChange({ ...o, likelihoods: replace(o.likelihoods, i, { ...f, source }) })} />
        </Group>
      ))}
      <button type="button" className="btn btn-small" onClick={() => onChange({ ...o, likelihoods: [...o.likelihoods, newFigure()] })}>Add likelihood</button>
      <Text label="What happens if we wait" rows={3} value={o.ifWeWait} onChange={(ifWeWait) => onChange({ ...o, ifWeWait })} />
      <SourceFields value={o.source} onChange={(source) => onChange({ ...o, source })} />
    </Group>
  );
}

function OutcomeItems({ title, hint, items, onChange, scored }: { title: string; hint: string; items: OutcomeItem[]; onChange: (i: OutcomeItem[]) => void; scored: boolean }) {
  return (
    <fieldset className="group">
      <legend>{title}</legend>
      <p className="hint">{hint}</p>
      {items.map((it, i) => (
        <div className="item-row" key={i}>
          <Text label={`Item ${i + 1}`} value={it.text} onChange={(text) => onChange(replace(items, i, { ...it, text }))} />
          {scored && <Text label="Only show for tag (optional)" value={it.tag} onChange={(tag) => onChange(replace(items, i, { ...it, tag: tag || undefined }))} />}
          <button type="button" className="btn btn-small" aria-label={`Remove item ${i + 1} from ${title}`} onClick={() => onChange(without(items, i))}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn btn-small" onClick={() => onChange([...items, { text: '' }])}>Add item to {title.toLowerCase()}</button>
    </fieldset>
  );
}

export function NodeForm({ module: m, node: n, onChange }: { module: Module; node: ModuleNode; onChange: Patch }) {
  const config = AUDIENCES[m.audience];
  return (
    <>
      <Text label="Title" value={n.title} onChange={(title) => onChange({ ...n, title })} />
      {n.type === 'topic' && (
        <>
          <Text label="Text" rows={8} value={n.body} onChange={(body) => onChange({ ...n, body })} hint="Leave a blank line between paragraphs. Start a line with “- ” for a bullet." />
          {config.urgentCare && <Check label="Show the emergency advice on this page" checked={!!n.urgent} onChange={(u) => onChange({ ...n, urgent: u || undefined })} />}
          <fieldset className="group">
            <legend>Video</legend>
            <Text label="Interview question" rows={2} value={n.question} onChange={(question) => onChange({ ...n, question: question || undefined })} hint="What the clinician answers on camera. Leave empty if this page needs no video." />
            <Text label="Points to cover" rows={4} value={n.covers} onChange={(covers) => onChange({ ...n, covers: covers || undefined })} hint="One per line. Only shown on the filming list." />
            <MediaField kind="video" label="Video" value={n.src} onChange={(src) => onChange({ ...n, src })} />
            <CaptionsField value={n.captions} onChange={(captions) => onChange({ ...n, captions })} />
            {(n.also ?? []).map((a, i) => (
              <Group key={i} title={`Extra question ${i + 1}`} onRemove={() => onChange({ ...n, also: without(n.also!, i) })}>
                <Pick label="For" value={a.audience} options={AUDIENCE_IDS.map((x) => ({ value: x, label: AUDIENCES[x].label }))} onChange={(v) => onChange({ ...n, also: replace(n.also!, i, { ...a, audience: v as AudienceId }) })} />
                <Text label="Question" rows={2} value={a.question} onChange={(question) => onChange({ ...n, also: replace(n.also!, i, { ...a, question }) })} />
              </Group>
            ))}
            <button type="button" className="btn btn-small" onClick={() => onChange({ ...n, also: [...(n.also ?? []), { audience: 'gp', question: '' }] })}>Add a question for another audience</button>
          </fieldset>
          <fieldset className="group">
            <legend>Picture</legend>
            <Text label="Picture idea" rows={2} value={n.imageIdea} onChange={(v) => onChange({ ...n, imageIdea: v || undefined })} hint="What picture would help. Shown on drafts until you add one." />
            <MediaField kind="image" label="Picture" value={n.image?.src} onChange={(src) => onChange({ ...n, image: src ? { alt: '', ...n.image, src } : undefined })} />
            {n.image && (
              <>
                <Text label="Describe the picture" rows={2} value={n.image.alt} onChange={(alt) => onChange({ ...n, image: { ...n.image!, alt } })} hint="Read aloud to people who can’t see it." />
                <Text label="Caption (optional)" value={n.image.caption} onChange={(v) => onChange({ ...n, image: { ...n.image!, caption: v || undefined } })} />
              </>
            )}
          </fieldset>
          {n.links.map((l, i) => (
            <Group key={l.id} title={`Link ${i + 1}`} onRemove={() => onChange({ ...n, links: without(n.links, i) })}>
              <Text label="Link text" value={l.label} onChange={(label) => onChange({ ...n, links: replace(n.links, i, { ...l, label }) })} />
              <NextPick module={m} self={n.id} value={l.next} onChange={(next) => onChange({ ...n, links: replace(n.links, i, { ...l, next }) })} label="Goes to" />
            </Group>
          ))}
          <button type="button" className="btn" onClick={() => onChange({ ...n, links: [...n.links, newLink()] })}>Add link</button>
        </>
      )}
      {n.type === 'video' && (
        <>
          <Text label="Script" rows={8} value={n.script} onChange={(script) => onChange({ ...n, script })} hint="Shows on a card until the video is ready, then becomes the transcript." />
          <MediaField kind="video" label="Video" value={n.src} onChange={(src) => onChange({ ...n, src })} />
          <CaptionsField value={n.captions} onChange={(captions) => onChange({ ...n, captions })} />
        </>
      )}
      {n.type === 'info' && (
        <>
          <Text label="Text" rows={8} value={n.body} onChange={(body) => onChange({ ...n, body })} hint="Leave a blank line between paragraphs. Start a line with “- ” for a bullet." />
          {config.urgentCare && <Check label="Show the emergency advice on this page" checked={!!n.urgent} onChange={(u) => onChange({ ...n, urgent: u || undefined })} />}
        </>
      )}
      {n.type === 'question' && (
        <>
          <Text label="Prompt" rows={3} value={n.prompt} onChange={(prompt) => onChange({ ...n, prompt })} hint={config.branchHint} />
          {config.scored && <Text label="Topic" value={n.topic} onChange={(topic) => onChange({ ...n, topic: topic || undefined })} hint="Groups the score, so the outcome can show gaps." />}
          {n.options.map((o, i) => {
            const set = (patch: Partial<typeof o>) => onChange({ ...n, options: replace(n.options, i, { ...o, ...patch }) });
            return (
              <Group key={o.id} title={`Answer ${i + 1}`} onRemove={() => onChange({ ...n, options: without(n.options, i) })}>
                <Text label="Answer text" value={o.label} onChange={(label) => set({ label })} />
                <NextPick module={m} self={n.id} value={o.next} onChange={(next) => set({ next })} label="Leads to" />
                {config.scored && (
                  <>
                    <Num label="Score" value={o.score} onChange={(v) => set({ score: Math.max(0, v ?? 0) })} />
                    <Text label="Feedback" rows={2} value={o.feedback} onChange={(feedback) => set({ feedback: feedback || undefined })} />
                    <Text label="Tags" value={o.tags.join(', ')} onChange={(v) => set({ tags: v ? v.split(',').map((t) => t.trimStart()) : [] })} hint="Separate with commas" />
                  </>
                )}
              </Group>
            );
          })}
          <button type="button" className="btn" onClick={() => onChange({ ...n, options: [...n.options, newAnswer()] })}>Add answer</button>
        </>
      )}
      {n.type === 'riskBenefit' && (
        <>
          <Text label="Introduction" rows={3} value={n.intro} onChange={(intro) => onChange({ ...n, intro })} hint="Keep it neutral. Don’t recommend an option." />
          {n.options.map((o, i) => (
            <CareOptionFields key={o.id} o={o} index={i} onChange={(x) => onChange({ ...n, options: replace(n.options, i, x) })}
              onRemove={n.options.length > 2 ? () => onChange({ ...n, options: without(n.options, i) }) : undefined} />
          ))}
          <button type="button" className="btn" onClick={() => onChange({ ...n, options: [...n.options, newCareOption()] })}>Add option</button>
        </>
      )}
      {n.type === 'checklist' && (
        <>
          <Text label="Prompt" rows={3} value={n.prompt} onChange={(prompt) => onChange({ ...n, prompt })} />
          <Lines label="Items to tick" rows={6} value={n.statements} onChange={(statements) => onChange({ ...n, statements })} hint="One per line. Balance them so no option looks better." />
          <Text label="Label for the notes box (optional)" value={n.notePrompt} onChange={(v) => onChange({ ...n, notePrompt: v || undefined })} />
        </>
      )}
      {n.type === 'outcome' && (
        <>
          <Text label="Summary" rows={3} value={n.summary} onChange={(summary) => onChange({ ...n, summary })} />
          {config.sections.map((s) => (
            <OutcomeItems key={s.key} title={s.title} hint={s.hint} scored={config.scored} items={n.sections[s.key] ?? []}
              onChange={(items) => onChange({ ...n, sections: { ...n.sections, [s.key]: items } })} />
          ))}
        </>
      )}
      {'next' in n && <NextPick module={m} self={n.id} value={n.next} onChange={(next) => onChange({ ...n, next })} label={n.type === 'topic' ? 'Returns to' : undefined} />}
    </>
  );
}
