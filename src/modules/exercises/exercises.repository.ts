import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ExerciseDraft } from './exercises.schemas.js';

const viewSelect = {
  id: true,
  grammarItemId: true,
  type: true,
  prompt: true,
  options: true,
  answer: true,
  acceptedAnswers: true,
  explanation: true,
  createdAt: true,
} satisfies Prisma.ExerciseSelect;

export type ExerciseRow = Prisma.ExerciseGetPayload<{
  select: typeof viewSelect;
}>;

export interface CreateAttemptInput {
  userId: string;
  exerciseId: string;
  answer: string;
  isCorrect: boolean;
  feedback: string | null;
}

@Injectable()
export class ExercisesRepository {
  constructor(private readonly prisma: PrismaService) {}

  createMany(
    userId: string,
    grammarItemId: string,
    drafts: ExerciseDraft[],
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<ExerciseRow[]> {
    return tx.exercise.createManyAndReturn({
      data: drafts.map((draft) => ({ ...draft, userId, grammarItemId })),
      select: viewSelect,
    });
  }

  findById(userId: string, id: string): Promise<ExerciseRow | null> {
    return this.prisma.exercise.findFirst({
      where: { id, userId },
      select: viewSelect,
    });
  }

  findByGrammarItem(
    userId: string,
    grammarItemId: string,
  ): Promise<ExerciseRow[]> {
    return this.prisma.exercise.findMany({
      where: { userId, grammarItemId },
      select: viewSelect,
      orderBy: { createdAt: 'asc' },
    });
  }

  async remove(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.exercise.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  }

  async createAttempt(
    input: CreateAttemptInput,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await tx.exerciseAttempt.create({ data: input });
  }
}
