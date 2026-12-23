import { AUDIENCES } from './audiences';
import type { Module } from './types';

/** Every fixed phrase a learner sees. Translated along with the module, so no screen is half English. */
const COMMON = {
  exit: 'Exit', start: 'Start', back: 'Back', continue: 'Continue', backTo: 'Back to {title}', startAgain: 'Start again',
  emergency: 'Emergency signs', close: 'Close and go back', language: 'Language',
  draft: 'DRAFT', draftNote: 'Not clinically approved. Don’t use for care.',
  uncheckedTranslation: 'This translation has not been checked. Use the English version if anything is unclear.',
  deeper: 'Find out more', read: 'Read',
  videoToCome: 'Video to come', pictureToCome: 'Picture to come', videoFailed: 'This video couldn’t load.',
  scriptHere: 'Here is the script.', transcript: 'Read the transcript',
  unfinished: 'This path isn’t finished', unfinishedNote: 'The author hasn’t chosen what comes next. Go back and try another choice.',
  notesHint: 'Don’t enter names or medical details. Notes aren’t saved: they go when you close or refresh this page.',
  nothing: 'Nothing chosen.', whatYouRead: 'What you read', nothingYet: 'Nothing yet.', leftBlank: '(left blank)',
  print: 'Print or save as PDF', saveCopy: 'Save a copy to print', printed: 'Printed {date}.',
  involves: 'What it involves', benefits: 'Benefits', risks: 'Risks', likely: 'How likely', wait: 'What happens if we wait', source: 'Source', reviewed: 'Reviewed',
  per100: '{n} in 100', under1: 'Fewer than 1 in 100', noFigure: 'No figure yet', figureUnchecked: 'A figure is ready, but its source has not been checked',
};
const SCORED = {
  score: 'Your score', outOf: '{score} out of {max}', scoreHint: 'Only the questions you saw count. Your first answer is the one scored.',
  readiness: 'Case readiness', noAnswers: 'No questions answered yet.', closeGaps: 'Close these gaps before the case:', noGaps: 'No gaps found in this module. Talk through the case with your supervisor.',
  toReview: 'Topics to review', allRight: 'None. You got every question right first time.', mastered: 'Mastered',
  record: 'Completion record', completed: 'Completed {date}', recordSaved: 'Saved in this browser.', recordPreview: 'Preview only. Nothing was saved.', notCpd: 'This is not a CPD certificate.',
  reflectionHint: 'Your reflection isn’t saved. Print it if you want to keep it.',
};
export type StringKey = keyof typeof COMMON | keyof typeof SCORED | 'notice' | 'forAudience' | `section.${string}`;

export const DEFAULT_STRINGS: Record<string, string> = { ...COMMON, ...SCORED };

export function uiStrings(m: Module): Record<string, string> {
  const c = AUDIENCES[m.audience];
  return {
    ...COMMON,
    ...(c.scored ? SCORED : {}),
    notice: c.notice,
    forAudience: `For ${c.label === 'GP' ? 'GPs' : `${c.label.toLowerCase()}s`}`,
    ...Object.fromEntries(c.sections.map((s) => [`section.${s.key}`, s.title])),
  };
}
