/** 앱 자체 피드백 — 로그인한 아무 사용자나 호출 가능한 쓰기 전용 엔드포인트(API.md 11장) */
import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AppFeedbackService } from './app-feedback.service';
import { CreateAppFeedbackDto } from './dto';

@ApiTags('app-feedback')
@Controller('app-feedback')
@UseGuards(JwtAuthGuard)
export class AppFeedbackController {
  constructor(private readonly appFeedback: AppFeedbackService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAppFeedbackDto) {
    return this.appFeedback.create(user.userId, user.teamId, dto);
  }
}
