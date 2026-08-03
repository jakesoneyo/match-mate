import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';

@Module({
  imports: [RealtimeModule], // MatchGateway.emitChatMessage 재사용(F7) — 새 게이트웨이 안 만든다
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
