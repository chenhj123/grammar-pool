import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import {
  listMistakesQuerySchema,
  mistakeIdParamSchema,
  updateMistakeSchema,
  type ListMistakesQuery,
  type UpdateMistakeDto,
} from './mistakes.schemas.js';
import { MistakesService } from './mistakes.service.js';

@ApiTags('mistakes')
@Controller('mistakes')
export class MistakesController {
  constructor(private readonly mistakes: MistakesService) {}

  /** The mistake book: open mistakes by default, newest first. */
  @Get()
  findAll(
    @CurrentUser('id') userId: string,
    @Query({ schema: listMistakesQuerySchema }) query: ListMistakesQuery,
  ) {
    return this.mistakes.findAll(userId, query);
  }

  /** Replaces the learner's note on a mistake. */
  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: mistakeIdParamSchema }) id: string,
    @Body({ schema: updateMistakeSchema }) body: UpdateMistakeDto,
  ) {
    return this.mistakes.updateNote(userId, id, body);
  }

  /** Marks an open mistake as learned. */
  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: mistakeIdParamSchema }) id: string,
  ) {
    return this.mistakes.resolve(userId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: mistakeIdParamSchema }) id: string,
  ): Promise<void> {
    return this.mistakes.remove(userId, id);
  }
}
