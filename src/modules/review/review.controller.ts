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
  cardIdParamSchema,
  createReviewCardSchema,
  reviewQueueQuerySchema,
  submitReviewSchema,
  type CreateReviewCardDto,
  type ReviewQueueQuery,
  type SubmitReviewDto,
} from './review.schemas.js';
import { ReviewService } from './review.service.js';

@ApiTags('review')
@Controller('review')
export class ReviewController {
  constructor(private readonly review: ReviewService) {}

  /** Puts a grammar item into the review plan. Items added with `addToReview` are already in it. */
  @Post('cards')
  enroll(
    @CurrentUser('id') userId: string,
    @Body({ schema: createReviewCardSchema }) body: CreateReviewCardDto,
  ) {
    return this.review.enroll(userId, body.grammarItemId);
  }

  /** The cards to review now: due reviews first, then new cards up to the day's limit. */
  @Get('queue')
  queue(
    @CurrentUser('id') userId: string,
    @Query({ schema: reviewQueueQuerySchema }) query: ReviewQueueQuery,
  ) {
    return this.review.getQueue(userId, query);
  }

  /** Records a review. Send the `stage` the card had in the queue, so a repeated submission is refused. */
  @Post('cards/:cardId/reviews')
  @HttpCode(HttpStatus.OK)
  submit(
    @CurrentUser('id') userId: string,
    @Param('cardId', { schema: cardIdParamSchema }) cardId: string,
    @Body({ schema: submitReviewSchema }) body: SubmitReviewDto,
  ) {
    return this.review.submitReview(userId, cardId, body);
  }

  /** Starts a card over from the first step, a mastered one included. */
  @Post('cards/:cardId/reset')
  @HttpCode(HttpStatus.OK)
  reset(
    @CurrentUser('id') userId: string,
    @Param('cardId', { schema: cardIdParamSchema }) cardId: string,
  ) {
    return this.review.resetCard(userId, cardId);
  }

  /** Takes a card out of the review plan. The grammar item and the review history stay. */
  @Delete('cards/:cardId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('cardId', { schema: cardIdParamSchema }) cardId: string,
  ): Promise<void> {
    return this.review.removeCard(userId, cardId);
  }
}
