/** 팀내 건의함(API.md 11장) — 조회는 팀원 전체, 상태 변경만 ADMIN */
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CreateFeedbackDto,
  ListFeedbackQueryDto,
  UpdateFeedbackStatusDto,
} from './dto';
import { FeedbackService } from './feedback.service';

@ApiTags('feedback')
@Controller('feedback')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListFeedbackQueryDto) {
    return this.feedback.list(
      user.teamId,
      query.status,
      query.page,
      query.limit,
    );
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFeedbackDto) {
    return this.feedback.create(user.teamId, user.userId, dto);
  }

  @Patch(':id/status')
  @Roles('ADMIN')
  updateStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateFeedbackStatusDto,
  ) {
    return this.feedback.updateStatus(user.teamId, id, dto);
  }
}
