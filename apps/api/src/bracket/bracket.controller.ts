/** 대진 오프닝 추첨 · 결과 입력/정정 · 득점/도움 태리 · 조회(API.md 8장) */
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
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
import { BracketService } from './bracket.service';
import { BracketDrawDto, CreateGameGoalDto, GameResultDto } from './dto';

@ApiTags('bracket')
@Controller('matches/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BracketController {
  constructor(private readonly bracket: BracketService) {}

  @Post('bracket/draw')
  @Roles('ADMIN')
  draw(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Body() dto: BracketDrawDto,
  ) {
    return this.bracket.draw(user.teamId, matchId, dto);
  }

  @Put('bracket/games/:gameNo/result')
  @Roles('ADMIN')
  submitResult(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Param('gameNo', ParseIntPipe) gameNo: number,
    @Body() dto: GameResultDto,
  ) {
    return this.bracket.submitResult(user.teamId, matchId, gameNo, dto);
  }

  @Get('bracket')
  getBracket(@CurrentUser() user: AuthUser, @Param('id') matchId: string) {
    return this.bracket.getBracket(user.teamId, matchId);
  }

  /** F3-7 — "+1 골" 태리. 스코어는 입력하지 않고 득점자(+도움자)만 골라 넘긴다 */
  @Post('bracket/games/:gameNo/goals')
  @Roles('ADMIN')
  addGoal(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Param('gameNo', ParseIntPipe) gameNo: number,
    @Body() dto: CreateGameGoalDto,
  ) {
    return this.bracket.addGoal(user.teamId, matchId, gameNo, dto);
  }

  /** F3-7 되돌리기 — 잘못 누른 골(대개 마지막 골) 취소 */
  @Delete('bracket/games/:gameNo/goals/:goalId')
  @Roles('ADMIN')
  deleteGoal(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Param('gameNo', ParseIntPipe) gameNo: number,
    @Param('goalId') goalId: string,
  ) {
    return this.bracket.deleteGoal(user.teamId, matchId, gameNo, goalId);
  }

  @Get('bracket/games/:gameNo/goals')
  listGoals(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Param('gameNo', ParseIntPipe) gameNo: number,
  ) {
    return this.bracket.listGoals(user.teamId, matchId, gameNo);
  }
}
