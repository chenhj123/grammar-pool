import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-node';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { minutes, Throttle } from '@nestjs/throttler';
import { GrammarService } from './grammar.service.js';
import {
  createGrammarItemSchema,
  exportGrammarItemsQuerySchema,
  grammarItemIdParamSchema,
  importGrammarItemsBodySchema,
  listGrammarItemsQuerySchema,
  updateGrammarItemSchema,
  type CreateGrammarItemDto,
  type ExportGrammarItemsQuery,
  type ImportGrammarItemsBody,
  type ListGrammarItemsQuery,
  type UpdateGrammarItemDto,
} from './grammar.schemas.js';
import { GrammarTransferService } from './grammar-transfer.service.js';

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

@ApiTags('grammar')
@Controller('grammar-items')
export class GrammarController {
  constructor(
    private readonly grammar: GrammarService,
    private readonly transfer: GrammarTransferService,
  ) {}

  /** Adds a grammar item. It enters the review plan unless `addToReview` is false. */
  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createGrammarItemSchema }) body: CreateGrammarItemDto,
  ) {
    return this.grammar.create(userId, body);
  }

  @Get()
  findAll(
    @CurrentUser('id') userId: string,
    @Query({ schema: listGrammarItemsQuerySchema })
    query: ListGrammarItemsQuery,
  ) {
    return this.grammar.findAll(userId, query);
  }

  /** The categories and tags in use, with their item counts. */
  @Get('facets')
  facets(@CurrentUser('id') userId: string) {
    return this.grammar.facets(userId);
  }

  /** Downloads every item as JSON or CSV, in the shape `import` accepts. */
  @Get('export')
  export(
    @CurrentUser('id') userId: string,
    @Query({ schema: exportGrammarItemsQuerySchema })
    query: ExportGrammarItemsQuery,
  ) {
    return this.transfer.export(userId, query.format);
  }

  /**
   * Imports items from a JSON or CSV file. Rows that fail validation are
   * reported by position and the rest are imported.
   */
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  @Post('import')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES } }),
  )
  import(
    @CurrentUser('id') userId: string,
    @Body({ schema: importGrammarItemsBodySchema })
    body: ImportGrammarItemsBody,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: MAX_IMPORT_BYTES })],
      }),
    )
    file: Express.Multer.File,
  ) {
    return this.transfer.import(userId, file.buffer, body);
  }

  @Get(':id')
  findOne(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: grammarItemIdParamSchema }) id: string,
  ) {
    return this.grammar.findOne(userId, id);
  }

  /** Examples and pitfalls replace the existing ones when they are sent. */
  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: grammarItemIdParamSchema }) id: string,
    @Body({ schema: updateGrammarItemSchema }) body: UpdateGrammarItemDto,
  ) {
    return this.grammar.update(userId, id, body);
  }

  /** Removes the item and its review card. The review history stays. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: grammarItemIdParamSchema }) id: string,
  ): Promise<void> {
    return this.grammar.remove(userId, id);
  }
}
