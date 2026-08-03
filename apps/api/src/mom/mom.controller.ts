/** MOM 익명 투표 · 진행률/개봉 결과 조회(API.md 9장) */
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MomVoteDto } from './dto';
import { MomService } from './mom.service';

@ApiTags('mom')
@Controller('matches/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MomController {
  constructor(private readonly mom: MomService) {}

  @Post('mom/vote')
  vote(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Body() dto: MomVoteDto,
  ) {
    return this.mom.vote(user.teamId, matchId, user.userId, dto);
  }

  @Get('mom')
  getMom(@CurrentUser() user: AuthUser, @Param('id') matchId: string) {
    return this.mom.getMom(user.teamId, matchId, user.userId);
  }
}
