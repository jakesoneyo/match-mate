/** 대진 오프닝 추첨 · 결과 입력/정정 · 조회(API.md 8장) */
import {
  Body,
  Controller,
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
import { BracketDrawDto, GameResultDto } from './dto';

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
}
