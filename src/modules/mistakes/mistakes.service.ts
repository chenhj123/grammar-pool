import { Injectable } from '@nestjs/common';
import { toPage, type Page } from '../../common/dto/pagination.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import {
  MistakesRepository,
  type MistakeWithDetails,
} from './mistakes.repository.js';
import type {
  ListMistakesQuery,
  UpdateMistakeDto,
} from './mistakes.schemas.js';

export interface MistakeView {
  id: string;
  grammarItemId: string;
  grammarItemTitle: string;
  exercise: {
    id: string;
    type: MistakeWithDetails['exercise']['type'];
    prompt: string;
    options: string[];
    answer: string;
    explanation: string;
  };
  wrongAnswer: string;
  note: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class MistakesService {
  constructor(private readonly mistakes: MistakesRepository) {}

  async findAll(
    userId: string,
    query: ListMistakesQuery,
  ): Promise<Page<MistakeView>> {
    const { items, total } = await this.mistakes.findMany(userId, query);
    return toPage(items.map(toView), total, query);
  }

  async updateNote(
    userId: string,
    id: string,
    dto: UpdateMistakeDto,
  ): Promise<MistakeView> {
    if (!(await this.mistakes.updateNote(userId, id, dto.note))) {
      throw notFound();
    }
    return this.findOne(userId, id);
  }

  /** Marks an open mistake as learned. */
  async resolve(userId: string, id: string): Promise<MistakeView> {
    if (!(await this.mistakes.resolve(userId, id, new Date()))) {
      throw notFound();
    }
    return this.findOne(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!(await this.mistakes.remove(userId, id))) {
      throw notFound();
    }
  }

  private async findOne(userId: string, id: string): Promise<MistakeView> {
    const mistake = await this.mistakes.findById(userId, id);
    if (!mistake) {
      throw notFound();
    }
    return toView(mistake);
  }
}

const notFound = (): AppException =>
  AppException.notFound('MISTAKE_NOT_FOUND', 'Mistake not found');

function toView(mistake: MistakeWithDetails): MistakeView {
  return {
    id: mistake.id,
    grammarItemId: mistake.grammarItemId,
    grammarItemTitle: mistake.grammarItem.title,
    exercise: mistake.exercise,
    wrongAnswer: mistake.wrongAnswer,
    note: mistake.note,
    resolvedAt: mistake.resolvedAt,
    createdAt: mistake.createdAt,
    updatedAt: mistake.updatedAt,
  };
}
