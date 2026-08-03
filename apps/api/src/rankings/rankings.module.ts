import { Module } from '@nestjs/common';
import { PlayerStatsModule } from '../stats/player-stats.module';
import { RankingsController } from './rankings.controller';
import { RankingsService } from './rankings.service';

@Module({
  imports: [PlayerStatsModule],
  controllers: [RankingsController],
  providers: [RankingsService],
})
export class RankingsModule {}
