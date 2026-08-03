/** 월간 MOM 랭킹 · 기간별 출석률 랭킹(API.md 10장) */
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AttendanceRankingQueryDto, MomRankingQueryDto } from './dto';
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
}
