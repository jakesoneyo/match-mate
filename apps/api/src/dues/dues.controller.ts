/** 회비 장부 — 방향 A(F8, API.md 4장). 조회는 전원, 토글은 ADMIN만(🛡). */
import {
  Body,
  Controller,
  Get,
  Param,
  Put,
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
import { DuesService } from './dues.service';
import { DuesQueryDto, ToggleDuesPaymentDto } from './dto';

@ApiTags('dues')
@Controller('teams/me/dues')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DuesController {
  constructor(private readonly dues: DuesService) {}

  @Get()
  getGrid(@CurrentUser() user: AuthUser, @Query() query: DuesQueryDto) {
    return this.dues.getGrid(user.teamId, query.year);
  }

  @Put(':userId/:yearMonth')
  @Roles('ADMIN')
  togglePayment(
    @CurrentUser() user: AuthUser,
    @Param('userId') userId: string,
    @Param('yearMonth') yearMonth: string,
    @Body() dto: ToggleDuesPaymentDto,
  ) {
    return this.dues.togglePayment(user.teamId, userId, yearMonth, dto);
  }
}
