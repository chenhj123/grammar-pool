import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import {
  statsRangeQuerySchema,
  type StatsRangeQuery,
} from './stats.schemas.js';
import { StatsService } from './stats.service.js';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  /** The dashboard: what is due, the streak, and how well the learner remembers. */
  @Get('overview')
  overview(@CurrentUser('id') userId: string) {
    return this.stats.overview(userId);
  }

  /** Cards coming due on each of the next days. */
  @Get('forecast')
  forecast(
    @CurrentUser('id') userId: string,
    @Query({ schema: statsRangeQuerySchema }) query: StatsRangeQuery,
  ) {
    return this.stats.forecast(userId, query);
  }

  /** Reviews and remembered cards per day. */
  @Get('retention')
  retention(
    @CurrentUser('id') userId: string,
    @Query({ schema: statsRangeQuerySchema }) query: StatsRangeQuery,
  ) {
    return this.stats.retention(userId, query);
  }

  /** Cards per category, by where they stand. */
  @Get('categories')
  categories(@CurrentUser('id') userId: string) {
    return this.stats.categories(userId);
  }
}
