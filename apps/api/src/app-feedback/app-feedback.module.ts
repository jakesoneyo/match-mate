import { Module } from '@nestjs/common';
import { AppFeedbackController } from './app-feedback.controller';
import { AppFeedbackService } from './app-feedback.service';

@Module({
  controllers: [AppFeedbackController],
  providers: [AppFeedbackService],
})
export class AppFeedbackModule {}
