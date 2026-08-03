/** 팀 채팅(API.md 11b장) — 팀당 채팅방 1개, 팀원 전체 조회/작성 가능(role 무관) */
import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ChatService } from './chat.service';
import { ListChatQueryDto, SendChatMessageDto } from './dto';

@ApiTags('chat')
@Controller('teams/me/chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListChatQueryDto) {
    return this.chat.listMessages(user.teamId, query.cursor, query.limit);
  }

  @Post()
  send(@CurrentUser() user: AuthUser, @Body() dto: SendChatMessageDto) {
    return this.chat.send(user.teamId, user.userId, dto);
  }
}
