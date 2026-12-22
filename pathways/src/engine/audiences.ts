import type { AudienceId } from './types';

export interface OutcomeSection {
  key: string;
  title: string;
  /** list = read only, tick = choose for the summary, write = text box. */
  mode: 'list' | 'tick' | 'write';
  hint: string;
}

/** Everything that differs between audiences lives here. The engine and UI never test for an audience id. */
export interface AudienceConfig {
  id: AudienceId;
  label: string;
  goalLabel: string;
  goalExample: string;
  scored: boolean;
  urgentCare: boolean;
  results: ('score' | 'record' | 'readiness' | 'mastery' | 'summary')[];
  sections: OutcomeSection[];
  notice: string;
  branchHint: string;
}

export const AUDIENCES: Record<AudienceId, AudienceConfig> = {
  parent: {
    id: 'parent',
    label: 'Parent',
    goalLabel: 'Next steps and questions to ask',
    goalExample: 'Help parents understand the options and prepare for the consultation.',
    scored: false,
    urgentCare: true,
    results: ['summary'],
    sections: [
      { key: 'nextSteps', title: 'Next steps', mode: 'list', hint: 'What a parent can do now' },
      { key: 'questions', title: 'Questions to ask', mode: 'tick', hint: 'Parents tick the ones they want on their summary' },
    ],
    notice:
      'This is general information. It does not assess your child, and it does not recommend one option over another.',
    branchHint:
      'Offer topics to read, not questions about symptoms. “Read about pain” is fine. “Does your child have pain?” is not.',
  },
  gp: {
    id: 'gp',
    label: 'GP',
    goalLabel: 'Score, reflection and completion record',
    goalExample: 'Help GPs assess, refer and counsel families with confidence.',
    scored: true,
    urgentCare: false,
    results: ['score', 'record'],
    sections: [
      { key: 'reflection', title: 'Reflection', mode: 'write', hint: 'Prompts the GP answers in their own words' },
    ],
    notice: 'For learning only. This module is not CPD accredited.',
    branchHint: 'Each branch is an answer. Give the best answer a point and send the others to a short recap.',
  },
  trainee: {
    id: 'trainee',
    label: 'Trainee',
    goalLabel: 'Case readiness and gaps',
    goalExample: 'Check a trainee is prepared before joining the case.',
    scored: true,
    urgentCare: false,
    results: ['score', 'readiness'],
    sections: [
      { key: 'beforeCase', title: 'Before the case', mode: 'list', hint: 'What to do or read before the case' },
    ],
    notice: 'For learning only. This does not certify competence or replace supervision.',
    branchHint: 'Each branch is a decision in the case. Wrong turns should show their consequence, then rejoin.',
  },
  student: {
    id: 'student',
    label: 'Student',
    goalLabel: 'Mastery and topics to review',
    goalExample: 'Test understanding of the core ideas and show what to revise.',
    scored: true,
    urgentCare: false,
    results: ['score', 'mastery'],
    sections: [
      { key: 'review', title: 'Where to go next', mode: 'list', hint: 'Reading or practice to suggest' },
    ],
    notice: 'For learning only.',
    branchHint: 'Each branch is an answer. Set a topic on every question so the outcome can show what to review.',
  },
};

export const AUDIENCE_IDS = Object.keys(AUDIENCES) as AudienceId[];
