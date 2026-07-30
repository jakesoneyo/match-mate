/** 매치 CRUD + ⭐ board 스냅샷(API.md 5장) */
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
import { BoardService } from './board.service';
import {
  CreateMatchDto,
  ListMatchesQueryDto,
  MatchStatusDto,
  UpdateMatchDto,
} from './dto';
import { MatchesService } from './matches.service';

@ApiTags('matches')
@Controller('matches')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MatchesController {
  constructor(
    private readonly matches: MatchesService,
    private readonly board: BoardService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListMatchesQueryDto) {
    return this.matches.list(user.teamId, user.userId, query);
  }

  @Post()
  @Roles('ADMIN')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateMatchDto) {
    return this.matches.create(user.teamId, dto);
  }

  @Patch(':id')
  @Roles('ADMIN')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateMatchDto,
  ) {
    return this.matches.update(user.teamId, id, dto);
  }

  @Patch(':id/status')
  @Roles('ADMIN')
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: MatchStatusDto,
  ) {
    return this.matches.changeStatus(user.teamId, id, dto);
  }

  @Get(':id/board')
  getBoard(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.board.getBoard(id, user.teamId, user.userId);
  }
}
