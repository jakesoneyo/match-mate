/** 팀 설정 · 멤버 관리(API.md 4장). 🔒 전체 + 🛡 ADMIN 전용은 @Roles로 구분한다. */
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { UpdateJerseysDto, UpdateMemberDto, UpdateTeamDto } from './dto';
import { TeamsService } from './teams.service';

@ApiTags('teams')
@Controller('teams/me')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  getMyTeam(@CurrentUser() user: AuthUser) {
    return this.teams.getMyTeam(user.teamId);
  }

  @Patch()
  @Roles('ADMIN')
  updateTeam(@CurrentUser() user: AuthUser, @Body() dto: UpdateTeamDto) {
    return this.teams.updateTeam(user.teamId, dto);
  }

  @Post('invite-code')
  @Roles('ADMIN')
  regenerateInviteCode(@CurrentUser() user: AuthUser) {
    return this.teams.regenerateInviteCode(user.teamId);
  }

  @Put('jerseys')
  @Roles('ADMIN')
  updateJerseys(@CurrentUser() user: AuthUser, @Body() dto: UpdateJerseysDto) {
    return this.teams.updateJerseys(user.teamId, dto);
  }

  @Get('members')
  listMembers(@CurrentUser() user: AuthUser) {
    return this.teams.listMembers(user.teamId);
  }

  @Patch('members/:userId')
  @Roles('ADMIN')
  updateMember(
    @CurrentUser() user: AuthUser,
    @Param('userId') userId: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.teams.updateMember(
      user.teamId,
      userId,
      { userId: user.userId },
      dto,
    );
  }
}
