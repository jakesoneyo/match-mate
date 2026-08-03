/** 밸런스 팀 자동 분할 · 수동 스왑(API.md 7장) — 전부 ADMIN 전용 */
import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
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
import { TeamSplitRequestDto, TeamSplitSwapDto } from './dto';
import { TeamSplitService } from './team-split.service';

@ApiTags('team-split')
@Controller('matches/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class TeamSplitController {
  constructor(private readonly teamSplit: TeamSplitService) {}

  @Post('team-split')
  split(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Body() dto: TeamSplitRequestDto,
  ) {
    return this.teamSplit.split(user.teamId, matchId, dto);
  }

  @Patch('team-split/swap')
  swap(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Body() dto: TeamSplitSwapDto,
  ) {
    return this.teamSplit.swap(user.teamId, matchId, dto);
  }
}
