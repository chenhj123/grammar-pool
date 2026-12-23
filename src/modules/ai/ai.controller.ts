import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { minutes, Throttle } from '@nestjs/throttler';
import {
  exerciseSuggestionRequestSchema,
  grammarSuggestionRequestSchema,
  sentenceCheckRequestSchema,
  type ExerciseSuggestionRequest,
  type GrammarSuggestionRequest,
  type SentenceCheckRequest,
} from './ai.schemas.js';
import { AiService } from './ai.service.js';

/** Calls to a language model are slow and cost quota, so they have a limit of their own. */
const AI_THROTTLE = { default: { limit: 20, ttl: minutes(1) } };

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** Drafts the content of a grammar item from its title. The draft is returned, not saved. */
  @Throttle(AI_THROTTLE)
  @Post('grammar-suggestions')
  @HttpCode(HttpStatus.OK)
  suggestGrammar(
    @CurrentUser('id') userId: string,
    @Body({ schema: grammarSuggestionRequestSchema })
    body: GrammarSuggestionRequest,
  ) {
    return this.ai.suggestGrammar(userId, body);
  }

  /** Drafts practice questions for a saved grammar item. The drafts are returned, not saved. */
  @Throttle(AI_THROTTLE)
  @Post('exercise-suggestions')
  @HttpCode(HttpStatus.OK)
  suggestExercises(
    @CurrentUser('id') userId: string,
    @Body({ schema: exerciseSuggestionRequestSchema })
    body: ExerciseSuggestionRequest,
  ) {
    return this.ai.suggestExercises(userId, body);
  }

  /** Judges a sentence the learner wrote to use a grammar point. */
  @Throttle(AI_THROTTLE)
  @Post('sentence-check')
  @HttpCode(HttpStatus.OK)
  checkSentence(
    @CurrentUser('id') userId: string,
    @Body({ schema: sentenceCheckRequestSchema }) body: SentenceCheckRequest,
  ) {
    return this.ai.checkSentence(userId, body);
  }
}
