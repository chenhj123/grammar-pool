import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { ExerciseType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AiService } from '../ai/ai.service.js';
import { GrammarItemsRepository } from '../grammar/grammar-items.repository.js';
import { MistakesRepository } from '../mistakes/mistakes.repository.js';
import {
  ExercisesRepository,
  type ExerciseRow,
} from './exercises.repository.js';
import type {
  CreateExercisesDto,
  ListExercisesQuery,
  SubmitAttemptDto,
} from './exercises.schemas.js';
import { isExactMatch } from './grading.js';

/** Question types with one right answer, graded by comparing text. */
const EXACT_MATCH_TYPES: ReadonlySet<ExerciseType> = new Set([
  'CLOZE',
  'CHOICE',
]);

export interface AttemptResult {
  exerciseId: string;
  isCorrect: boolean;
  /** The grader's comment, for the types the language model judges. */
  feedback: string | null;
  correctAnswer: string;
  explanation: string;
}

@Injectable()
export class ExercisesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exercises: ExercisesRepository,
    private readonly items: GrammarItemsRepository,
    private readonly mistakes: MistakesRepository,
    private readonly ai: AiService,
  ) {}

  /** Saves practice questions for a grammar item. */
  async create(
    userId: string,
    dto: CreateExercisesDto,
  ): Promise<ExerciseRow[]> {
    const item = await this.items.findById(userId, dto.grammarItemId);
    if (!item) {
      throw AppException.notFound(
        'GRAMMAR_ITEM_NOT_FOUND',
        'Grammar item not found',
      );
    }
    return this.exercises.createMany(userId, item.id, dto.exercises);
  }

  findAll(
    userId: string,
    { grammarItemId }: ListExercisesQuery,
  ): Promise<ExerciseRow[]> {
    return this.exercises.findByGrammarItem(userId, grammarItemId);
  }

  /**
   * Grades an answer, records the attempt, and files a wrong one in the
   * mistake book.
   */
  async submitAttempt(
    userId: string,
    exerciseId: string,
    { answer }: SubmitAttemptDto,
  ): Promise<AttemptResult> {
    const exercise = await this.exercises.findById(userId, exerciseId);
    if (!exercise) {
      throw AppException.notFound('EXERCISE_NOT_FOUND', 'Exercise not found');
    }

    const { isCorrect, feedback } = await this.grade(userId, exercise, answer);

    await this.prisma.$transaction(async (tx) => {
      await this.exercises.createAttempt(
        { userId, exerciseId, answer, isCorrect, feedback },
        tx,
      );
      if (!isCorrect) {
        await this.mistakes.recordMiss(
          userId,
          {
            grammarItemId: exercise.grammarItemId,
            exerciseId,
            wrongAnswer: answer,
          },
          tx,
        );
      }
    });

    return {
      exerciseId,
      isCorrect,
      feedback,
      correctAnswer: exercise.answer,
      explanation: exercise.explanation,
    };
  }

  async remove(userId: string, exerciseId: string): Promise<void> {
    if (!(await this.exercises.remove(userId, exerciseId))) {
      throw AppException.notFound('EXERCISE_NOT_FOUND', 'Exercise not found');
    }
  }

  private async grade(
    userId: string,
    exercise: ExerciseRow,
    answer: string,
  ): Promise<{ isCorrect: boolean; feedback: string | null }> {
    if (EXACT_MATCH_TYPES.has(exercise.type)) {
      return { isCorrect: isExactMatch(exercise, answer), feedback: null };
    }

    const item = await this.items.findById(userId, exercise.grammarItemId);
    if (!item) {
      throw AppException.notFound(
        'GRAMMAR_ITEM_NOT_FOUND',
        'Grammar item not found',
      );
    }
    const check = await this.ai.checkAnswer(userId, item.id, {
      grammarTitle: item.title,
      type: exercise.type,
      prompt: exercise.prompt,
      expectedAnswer: exercise.answer,
      answer,
    });
    return { isCorrect: check.isCorrect, feedback: check.feedback };
  }
}
