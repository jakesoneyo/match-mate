import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { PlayerStatsModule } from '../stats/player-stats.module';
import { TeamSplitController } from './team-split.controller';
import { TeamSplitService } from './team-split.service';

@Module({
  imports: [RealtimeModule, PlayerStatsModule],
  controllers: [TeamSplitController],
  providers: [TeamSplitService],
})
export class TeamSplitModule {}
