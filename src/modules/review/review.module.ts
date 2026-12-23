import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { ReviewCardsRepository } from './review-cards.repository.js';
import { ReviewController } from './review.controller.js';
import { ReviewService } from './review.service.js';

@Module({
  imports: [UsersModule],
  controllers: [ReviewController],
  providers: [ReviewCardsRepository, ReviewService],
  exports: [ReviewCardsRepository, ReviewService],
})
export class ReviewModule {}
