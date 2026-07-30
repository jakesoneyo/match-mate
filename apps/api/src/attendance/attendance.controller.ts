/** 참석 투표 · 미투표자 · 게스트 조정 · 출석 체크(API.md 6장) */
import {
  Body,
  Controller,
  Delete,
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
import { AttendanceService } from './attendance.service';
import { CheckinDto, GuestUpdateDto, VoteDto } from './dto';

@ApiTags('attendance')
@Controller('matches/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Put('vote')
  vote(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Body() dto: VoteDto,
  ) {
    return this.attendance.vote(user.teamId, matchId, user.userId, dto);
  }

  @Get('non-voters')
  @Roles('ADMIN')
  nonVoters(@CurrentUser() user: AuthUser, @Param('id') matchId: string) {
    return this.attendance.nonVoters(user.teamId, matchId);
  }

  @Patch('guests/:guestId')
  @Roles('ADMIN')
  updateGuest(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Param('guestId') guestId: string,
    @Body() dto: GuestUpdateDto,
  ) {
    return this.attendance.updateGuest(user.teamId, matchId, guestId, dto);
  }

  @Post('checkin')
  checkin(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Body() dto: CheckinDto,
  ) {
    return this.attendance.checkin(
      user.teamId,
      matchId,
      { userId: user.userId, role: user.role },
      dto,
    );
  }

  @Delete('checkin/:userId')
  @Roles('ADMIN')
  deleteCheckin(
    @CurrentUser() user: AuthUser,
    @Param('id') matchId: string,
    @Param('userId') userId: string,
  ) {
    return this.attendance.deleteCheckin(user.teamId, matchId, userId);
  }
}
