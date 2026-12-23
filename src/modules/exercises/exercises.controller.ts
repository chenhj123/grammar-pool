import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import {
  createExercisesSchema,
  exerciseIdParamSchema,
  listExercisesQuerySchema,
  submitAttemptSchema,
  type CreateExercisesDto,
  type ListExercisesQuery,
  type SubmitAttemptDto,
} from './exercises.schemas.js';
import { ExercisesService } from './exercises.service.js';

@ApiTags('exercises')
@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercises: ExercisesService) {}

  /** Saves practice questions for a grammar item, the drafts of `POST /ai/exercise-suggestions` for instance. */
  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createExercisesSchema }) body: CreateExercisesDto,
  ) {
    return this.exercises.create(userId, body);
  }

  /** The questions of one grammar item, with their answers. The review queue sends them without. */
  @Get()
  findAll(
    @CurrentUser('id') userId: string,
    @Query({ schema: listExercisesQuerySchema }) query: ListExercisesQuery,
  ) {
    return this.exercises.findAll(userId, query);
  }

  /**
   * Answers a question. The response says whether the answer is right and
   * shows the expected answer; a wrong one goes to the mistake book.
   */
  @Post(':id/attempts')
  @HttpCode(HttpStatus.OK)
  attempt(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: exerciseIdParamSchema }) id: string,
    @Body({ schema: submitAttemptSchema }) body: SubmitAttemptDto,
  ) {
    return this.exercises.submitAttempt(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: exerciseIdParamSchema }) id: string,
  ): Promise<void> {
    return this.exercises.remove(userId, id);
  }
}
