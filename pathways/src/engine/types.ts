export type AudienceId = 'parent' | 'gp' | 'trainee' | 'student';
export type Status = 'draft' | 'reviewed' | 'published';
/** null = not linked yet. */
export type Link = string | null;

interface NodeBase {
  id: string;
  title: string;
  /** Canvas position in the editor. Never affects playback or review status. */
  position?: { x: number; y: number };
}

export interface VideoNode extends NodeBase {
  type: 'video';
  /** Shown on the placeholder card, and as the transcript once a video exists. */
  script: string;
  src?: string;
  /** WebVTT text, kept inline so a module is one portable file. */
  captions?: string;
  next: Link;
}

export interface InfoNode extends NodeBase {
  type: 'info';
  body: string;
  urgent?: boolean;
  next: Link;
}

export interface TopicLink {
  id: string;
  label: string;
  next: Link;
}

/** One subject at one depth: a video, a picture and text, then links to go deeper. */
export interface TopicNode extends NodeBase {
  type: 'topic';
  body: string;
  /** What the clinician answers on camera. Author-only. Empty = no video planned. */
  question?: string;
  /** Points to cover on camera, one per line. Author-only. */
  covers?: string;
  /** Extra questions to film in the same sitting, for other audiences. Author-only. */
  also?: { audience: AudienceId; question: string }[];
  src?: string;
  captions?: string;
  image?: { src: string; alt: string; caption?: string };
  /** What picture would help. Author-only until the picture exists. */
  imageIdea?: string;
  urgent?: boolean;
  links: TopicLink[];
  /** Where to return to. The top page has none. */
  next: Link;
}

export interface AnswerOption {
  id: string;
  label: string;
  next: Link;
  score: number;
  tags: string[];
  feedback?: string;
}

export interface QuestionNode extends NodeBase {
  type: 'question';
  prompt: string;
  topic?: string;
  options: AnswerOption[];
}

export interface Source {
  citation: string;
  url?: string;
  /** ISO date the source was last checked. */
  reviewDate: string;
}

export interface Figure {
  id: string;
  label: string;
  /** null = not supplied. Never displayed as zero. */
  per100: number | null;
  source: Source;
}

export interface CareOption {
  id: string;
  name: string;
  summary: string;
  benefits: string[];
  risks: string[];
  likelihoods: Figure[];
  ifWeWait: string;
  source: Source;
}

export interface RiskBenefitNode extends NodeBase {
  type: 'riskBenefit';
  intro: string;
  options: CareOption[];
  next: Link;
}

export interface ChecklistNode extends NodeBase {
  type: 'checklist';
  prompt: string;
  statements: string[];
  notePrompt?: string;
  next: Link;
}

export interface OutcomeItem {
  text: string;
  /** When set, the item appears only if an answer gave this tag. */
  tag?: string;
}

export interface OutcomeNode extends NodeBase {
  type: 'outcome';
  summary: string;
  /** Keyed by the section keys in the audience config. */
  sections: Record<string, OutcomeItem[]>;
}

export type ModuleNode =
  | TopicNode
  | VideoNode
  | InfoNode
  | QuestionNode
  | RiskBenefitNode
  | ChecklistNode
  | OutcomeNode;
export type NodeType = ModuleNode['type'];

export interface UrgentCare {
  heading: string;
  intro: string;
  signs: string[];
  action: string;
}

export interface Review {
  reviewer: string;
  role: string;
  date: string;
}

export interface Module {
  schema: 1;
  id: string;
  title: string;
  topic: string;
  audience: AudienceId;
  goal: string;
  /** Where the clinical content came from and who has approved it. */
  provenance: string;
  status: Status;
  review?: Review;
  urgentCare?: UrgentCare;
  startId: string;
  nodes: ModuleNode[];
  updatedAt: string;
}
