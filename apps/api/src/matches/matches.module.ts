import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { BoardService } from './board.service';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';

@Module({
  imports: [RealtimeModule],
  controllers: [MatchesController],
  providers: [MatchesService, BoardService],
  exports: [MatchesService],
})
export class MatchesModule {}
