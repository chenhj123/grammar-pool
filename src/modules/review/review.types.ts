import type {
  CardStatus,
  ExerciseType,
  ReviewRating,
} from '../../generated/prisma/enums.js';

export interface ReviewCardView {
  id: string;
  grammarItemId: string;
  stage: number;
  status: CardStatus;
  intervalMinutes: number;
  nextReviewAt: Date;
  lastReviewedAt: Date | null;
  reviewCount: number;
  lapseCount: number;
}

export interface GrammarExampleView {
  id: string;
  sentence: string;
  translation: string;
  note: string | null;
}

export interface GrammarPitfallView {
  id: string;
  wrong: string;
  correct: string;
  explanation: string | null;
}

/** A grammar item as a review shows it: everything the learner recalls against. */
export interface ReviewGrammarItemView {
  id: string;
  title: string;
  category: string;
  tags: string[];
  summary: string;
  explanation: string;
  usageNotes: string;
  difficulty: number;
  examples: GrammarExampleView[];
  pitfalls: GrammarPitfallView[];
}

/** A question without its answer. */
export interface ExercisePromptView {
  id: string;
  type: ExerciseType;
  prompt: string;
  options: string[];
}

export interface ReviewQueueItem {
  card: ReviewCardView;
  isNew: boolean;
  grammarItem: ReviewGrammarItemView;
  exercises: ExercisePromptView[];
}

export interface ReviewQueueMeta {
  /** Cards waiting for review right now. */
  dueCount: number;
  /** Never-reviewed cards waiting to be learned. */
  newCount: number;
  /** New cards held back by today's limit. */
  newCardsDeferred: number;
  newStartedToday: number;
  dailyNewLimit: number;
}

export interface ReviewQueue {
  items: ReviewQueueItem[];
  meta: ReviewQueueMeta;
}

export interface ReviewOutcomeView {
  rating: ReviewRating;
  stageBefore: number;
  stageAfter: number;
  intervalMinutes: number;
  nextReviewAt: Date;
  lapsed: boolean;
  mastered: boolean;
}
