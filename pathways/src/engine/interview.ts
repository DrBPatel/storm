import { AUDIENCES } from './audiences';
import type { Module, TopicNode } from './types';

/** Pages waiting for a video of the clinician answering a question, in the order they appear. */
export const filmingList = (m: Module) =>
  m.nodes.filter((n): n is TopicNode => n.type === 'topic' && !!n.question?.trim());

export const coverPoints = (n: TopicNode) => (n.covers ?? '').split('\n').map((s) => s.trim()).filter(Boolean);

export const FILMING_TIPS = [
  'Film one clip per question. Say the question first, so the clip makes sense on its own.',
  'Talk to one parent, not a room. Aim for one to two minutes.',
  'The points are reminders, not a script. Skip any that don’t apply.',
  'Leave out numbers and doses unless you have the source. Each one needs a source and review date.',
  'Export each clip as MP4 at 720p. Files must be under 32 MB.',
  'Leave out anything that could identify a patient.',
];

/** The questions as one document to read from while filming. */
export function interviewText(m: Module): string {
  const nodes = filmingList(m);
  const label = AUDIENCES[m.audience].label;
  const lines = [`# Interview questions: ${m.title}`, '', 'DRAFT. The questions and points were written by AI. Change any that aren’t how you’d ask it.', '', '## Before you film', '', ...FILMING_TIPS.map((t) => `- ${t}`), '', `## For the ${label.toLowerCase()} videos`, ''];
  nodes.forEach((n, i) => {
    lines.push(`### ${i + 1}. ${n.question}`, '', `Goes on the page “${n.title}”.`, '', ...coverPoints(n).map((c) => `- ${c}`), '');
  });
  for (const audience of [...new Set(nodes.flatMap((n) => (n.also ?? []).map((a) => a.audience)))]) {
    lines.push(`## While the camera is on: ${AUDIENCES[audience].label} questions`, '', 'Film these as separate clips, for the education modules.', '');
    nodes.forEach((n) => n.also?.filter((a) => a.audience === audience).forEach((a) => lines.push(`- **${n.title}:** ${a.question}`)));
    lines.push('');
  }
  return lines.join('\n');
}
