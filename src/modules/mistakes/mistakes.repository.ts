import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListMistakesQuery } from './mistakes.schemas.js';

const detailsInclude = {
  grammarItem: { select: { title: true } },
  exercise: {
    select: {
      id: true,
      type: true,
      prompt: true,
      options: true,
      answer: true,
      explanation: true,
    },
  },
} satisfies Prisma.MistakeEntryInclude;

/** A mistake with the question it was made on and the grammar point behind it. */
export type MistakeWithDetails = Prisma.MistakeEntryGetPayload<{
  include: typeof detailsInclude;
}>;

export interface RecordMissInput {
  grammarItemId: string;
  exerciseId: string;
  wrongAnswer: string;
}

@Injectable()
export class MistakesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Files a wrong answer. Missing the same question again reopens the entry with the new answer. */
  async recordMiss(
    userId: string,
    { grammarItemId, exerciseId, wrongAnswer }: RecordMissInput,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await tx.mistakeEntry.upsert({
      where: { exerciseId },
      create: { userId, grammarItemId, exerciseId, wrongAnswer },
      update: { wrongAnswer, resolvedAt: null, createdAt: new Date() },
    });
  }

  async findMany(
    userId: string,
    { status, page, pageSize }: ListMistakesQuery,
  ): Promise<{ items: MistakeWithDetails[]; total: number }> {
    const where: Prisma.MistakeEntryWhereInput = {
      userId,
      ...(status === 'open' && { resolvedAt: null }),
      ...(status === 'resolved' && { resolvedAt: { not: null } }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.mistakeEntry.findMany({
        where,
        include: detailsInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.mistakeEntry.count({ where }),
    ]);
    return { items, total };
  }

  findById(
    userId: string,
    id: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<MistakeWithDetails | null> {
    return tx.mistakeEntry.findFirst({
      where: { id, userId },
      include: detailsInclude,
    });
  }

  async updateNote(
    userId: string,
    id: string,
    note: string | null,
  ): Promise<boolean> {
    const { count } = await this.prisma.mistakeEntry.updateMany({
      where: { id, userId },
      data: { note },
    });
    return count > 0;
  }

  /** Marks an open mistake as learned. `false` when the learner has no such open mistake. */
  async resolve(
    userId: string,
    id: string,
    resolvedAt: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.mistakeEntry.updateMany({
      where: { id, userId, resolvedAt: null },
      data: { resolvedAt },
    });
    return count > 0;
  }

  async remove(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.mistakeEntry.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  }
}
