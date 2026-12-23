import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type {
  AiGenerationStatus,
  AiTask,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface AiGenerationRecord {
  userId: string;
  grammarItemId: string | null;
  task: AiTask;
  status: AiGenerationStatus;
  model: string;
  promptVersion: string;
  input: Prisma.InputJsonValue;
  output?: Prisma.InputJsonValue;
  error?: string;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
}

@Injectable()
export class AiGenerationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async record(record: AiGenerationRecord): Promise<void> {
    await this.prisma.aiGeneration.create({ data: record });
  }
}
