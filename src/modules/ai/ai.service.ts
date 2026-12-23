import { Injectable, Logger } from '@nestjs/common';
import {
  AiBudgetExceededError,
  AiConfigurationError,
  AiModelError,
  AiOutputError,
  AiService as ModelService,
  type AiObjectCallOptions,
  type AiObjectResult,
  type AiSchema,
  type InferSchemaOutput,
} from '@nestjs/ai';
import { ConfigService } from '@nestjs/config';
import { APICallError } from 'ai';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AiTask } from '../../generated/prisma/enums.js';
import { GrammarItemsRepository } from '../grammar/grammar-items.repository.js';
import { AiGenerationsRepository } from './ai-generations.repository.js';
import {
  ANSWER_CHECK_INSTRUCTIONS,
  EXERCISE_INSTRUCTIONS,
  GRAMMAR_SUGGESTION_INSTRUCTIONS,
  PROMPT_VERSION,
  answerCheckPrompt,
  exercisePrompt,
  grammarSuggestionPrompt,
  withAnswerShape,
  type AnswerCheckInput,
} from './ai.prompts.js';
import {
  answerCheckSchema,
  exerciseSuggestionSchema,
  grammarSuggestionSchema,
  type AnswerCheck,
  type ExerciseSuggestionRequest,
  type GrammarSuggestion,
  type GrammarSuggestionRequest,
  type SentenceCheckRequest,
} from './ai.schemas.js';
import {
  exerciseDraftSchema,
  type ExerciseDraft,
} from '../exercises/exercises.schemas.js';

interface CallContext {
  userId: string;
  grammarItemId: string | null;
  task: AiTask;
  input: unknown;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly models: ModelService,
    private readonly config: ConfigService<Env, true>,
    private readonly generations: AiGenerationsRepository,
    private readonly items: GrammarItemsRepository,
  ) {}

  /** Drafts the content of a grammar item from its title. Nothing is saved: the learner edits and saves it. */
  suggestGrammar(
    userId: string,
    request: GrammarSuggestionRequest,
  ): Promise<GrammarSuggestion> {
    return this.run(
      {
        userId,
        grammarItemId: null,
        task: 'GRAMMAR_SUGGESTION',
        input: request,
      },
      () =>
        this.generate({
          label: 'grammar-suggestion',
          schema: grammarSuggestionSchema,
          schemaName: 'grammar_suggestion',
          instructions: withAnswerShape(
            GRAMMAR_SUGGESTION_INSTRUCTIONS,
            grammarSuggestionSchema,
          ),
          prompt: grammarSuggestionPrompt(request),
        }),
    );
  }

  /** Drafts practice questions for a saved grammar item. Nothing is saved. */
  async suggestExercises(
    userId: string,
    request: ExerciseSuggestionRequest,
  ): Promise<ExerciseDraft[]> {
    const item = await this.findItem(userId, request.grammarItemId);
    const suggestion = await this.run(
      {
        userId,
        grammarItemId: item.id,
        task: 'EXERCISE_GENERATION',
        input: request,
      },
      () =>
        this.generate({
          label: 'exercise-generation',
          schema: exerciseSuggestionSchema,
          schemaName: 'exercise_suggestions',
          instructions: withAnswerShape(
            EXERCISE_INSTRUCTIONS,
            exerciseSuggestionSchema,
          ),
          prompt: exercisePrompt(item, request),
        }),
    );
    // A question the learner could not answer as written is no use; keep the ones that hold together.
    return suggestion.exercises.filter(
      (exercise) => exerciseDraftSchema.safeParse(exercise).success,
    );
  }

  /** Judges a sentence the learner wrote to use a grammar point. */
  async checkSentence(
    userId: string,
    request: SentenceCheckRequest,
  ): Promise<AnswerCheck> {
    const item = await this.findItem(userId, request.grammarItemId);
    return this.checkAnswer(userId, item.id, {
      grammarTitle: item.title,
      type: 'SENTENCE',
      prompt: '用该语法点造一个句子。',
      answer: request.sentence,
    });
  }

  /** Judges an answer to a practice question. The exercises module calls this for the open-ended types. */
  checkAnswer(
    userId: string,
    grammarItemId: string,
    input: AnswerCheckInput,
  ): Promise<AnswerCheck> {
    return this.run(
      { userId, grammarItemId, task: 'ANSWER_CHECK', input },
      () =>
        this.generate({
          label: 'answer-check',
          schema: answerCheckSchema,
          schemaName: 'answer_check',
          instructions: withAnswerShape(
            ANSWER_CHECK_INSTRUCTIONS,
            answerCheckSchema,
          ),
          prompt: answerCheckPrompt(input),
        }),
    );
  }

  /**
   * Calls the model for an object, once more when its answer does not fit
   * the schema. An answer that is not valid is never retried by the model
   * itself, so the repair is asked for here.
   */
  private async generate<S extends AiSchema>(
    options: AiObjectCallOptions<S>,
  ): Promise<AiObjectResult<InferSchemaOutput<S>>> {
    try {
      return await this.models.generateObject(options);
    } catch (error) {
      if (!(error instanceof AiOutputError)) {
        throw error;
      }
      this.logger.warn(
        `${options.label}: the answer did not match the schema, asking once more`,
      );
      return this.models.generateObject({
        ...options,
        label: `${options.label}-repair`,
        // The message repeats the whole rejected answer and every problem with
        // it, so it is trimmed to keep the prompt within reason.
        prompt: `${options.prompt}\n\nYour previous answer was rejected: ${trim(error.message)}\nReturn an object that matches the schema exactly.`,
      });
    }
  }

  /** Runs one model call, logs what it cost, and turns its failures into the application's errors. */
  private async run<T>(
    context: CallContext,
    call: () => Promise<AiObjectResult<T>>,
  ): Promise<T> {
    const configuredModel = this.config.get('AI_MODEL', { infer: true });
    if (!this.config.get('AI_API_KEY', { infer: true })) {
      throw AppException.serviceUnavailable(
        'AI_NOT_CONFIGURED',
        'The language model is not configured. Set AI_API_KEY and restart the application.',
      );
    }

    const startedAt = Date.now();
    try {
      const result = await call();
      await this.log({
        ...context,
        status: 'SUCCESS',
        model: result.model.modelId,
        output: result.object as Prisma.InputJsonValue,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        durationMs: Date.now() - startedAt,
      });
      return result.object;
    } catch (error) {
      await this.log({
        ...context,
        status: 'FAILED',
        model: configuredModel,
        error: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - startedAt,
      });
      throw toAppException(error);
    }
  }

  /** The log is best effort: a failure to write it must not replace the answer or the error. */
  private async log(
    record: CallContext & {
      status: 'SUCCESS' | 'FAILED';
      model: string;
      output?: Prisma.InputJsonValue;
      error?: string;
      inputTokens?: number;
      outputTokens?: number;
      durationMs: number;
    },
  ): Promise<void> {
    try {
      await this.generations.record({
        userId: record.userId,
        grammarItemId: record.grammarItemId,
        task: record.task,
        status: record.status,
        model: record.model,
        promptVersion: PROMPT_VERSION,
        input: record.input as Prisma.InputJsonValue,
        output: record.output,
        error: record.error,
        inputTokens: record.inputTokens ?? 0,
        outputTokens: record.outputTokens ?? 0,
        durationMs: record.durationMs,
      });
    } catch (error) {
      this.logger.error(
        'Could not log the model call',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private async findItem(userId: string, grammarItemId: string) {
    const item = await this.items.findById(userId, grammarItemId);
    if (!item) {
      throw AppException.notFound(
        'GRAMMAR_ITEM_NOT_FOUND',
        'Grammar item not found',
      );
    }
    return item;
  }
}

/** Keeps a validation message short enough to send back to the model. */
function trim(message: string, limit = 2_000): string {
  return message.length > limit ? `${message.slice(0, limit)}…` : message;
}

function toAppException(error: unknown): unknown {
  if (error instanceof AiOutputError) {
    return AppException.badGateway(
      'AI_INVALID_OUTPUT',
      'The model returned an answer that could not be used. Try again.',
    );
  }
  if (error instanceof AiModelError) {
    const status =
      error.cause instanceof APICallError ? error.cause.statusCode : undefined;
    if (status === 401 || status === 403) {
      return AppException.badGateway(
        'AI_AUTH_FAILED',
        'The model provider rejected the API key. Check AI_API_KEY.',
      );
    }
    if (status === 429) {
      return AppException.serviceUnavailable(
        'AI_RATE_LIMITED',
        'The model provider is rate limiting requests. Try again in a minute.',
      );
    }
    return AppException.serviceUnavailable(
      'AI_UNAVAILABLE',
      'The language model is unavailable. Try again in a minute.',
    );
  }
  if (
    error instanceof AiBudgetExceededError ||
    error instanceof AiConfigurationError
  ) {
    return AppException.badGateway(
      'AI_MISCONFIGURED',
      'The language model is misconfigured.',
    );
  }
  return error;
}
