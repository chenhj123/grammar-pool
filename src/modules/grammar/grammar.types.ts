import type {
  CardStatus,
  GrammarSource,
} from '../../generated/prisma/enums.js';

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

/** Where the item stands in the review plan. */
export interface ReviewCardBrief {
  id: string;
  status: CardStatus;
  stage: number;
  nextReviewAt: Date;
}

export interface GrammarItemView {
  id: string;
  title: string;
  category: string;
  tags: string[];
  summary: string;
  explanation: string;
  usageNotes: string;
  difficulty: number;
  source: GrammarSource;
  examples: GrammarExampleView[];
  pitfalls: GrammarPitfallView[];
  reviewCard: ReviewCardBrief | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FacetCount {
  name: string;
  count: number;
}

/** The categories and tags in use, with how many items carry each. */
export interface GrammarFacets {
  categories: FacetCount[];
  tags: FacetCount[];
}

export interface ImportFailure {
  /** 1-based position of the row in the file: the first item of a JSON array, or the line of a CSV file. */
  row: number;
  message: string;
}

export interface ImportResult {
  imported: number;
  failed: ImportFailure[];
}
