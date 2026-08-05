/** 월간 MOM 랭킹 · 기간별 출석률 랭킹(API.md 10장) */
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  AttendanceGridQueryDto,
  AttendanceRankingQueryDto,
  GoalRankingQueryDto,
  MomRankingQueryDto,
} from './dto';
import { RankingsService } from './rankings.service';

@ApiTags('rankings')
@Controller('rankings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RankingsController {
  constructor(private readonly rankings: RankingsService) {}

  @Get('mom')
  momRanking(
    @CurrentUser() user: AuthUser,
    @Query() query: MomRankingQueryDto,
  ) {
    return this.rankings.momRanking(user.teamId, query.month);
  }

  @Get('attendance')
  attendanceRanking(
    @CurrentUser() user: AuthUser,
    @Query() query: AttendanceRankingQueryDto,
  ) {
    return this.rankings.attendanceRanking(user.teamId, query.from, query.to);
  }

  /** F8-e — 출석 현황 그리드(구글시트의 이름×날짜 1/0 표 대체). 조회 전용, 새 쓰기 없음 */
  @Get('attendance-grid')
  attendanceGrid(
    @CurrentUser() user: AuthUser,
    @Query() query: AttendanceGridQueryDto,
  ) {
    return this.rankings.attendanceGrid(user.teamId, query.year);
  }

  /** F3-7 — 시즌 득점왕 랭킹(득점 + 도움) */
  @Get('goals')
  goalRanking(
    @CurrentUser() user: AuthUser,
    @Query() query: GoalRankingQueryDto,
  ) {
    return this.rankings.goalRanking(user.teamId, query.from, query.to);
  }
}
