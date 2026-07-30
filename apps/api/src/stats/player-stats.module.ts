import { Module } from '@nestjs/common';
import { PlayerStatsRepository } from './player-stats.repository';

@Module({
  providers: [PlayerStatsRepository],
  exports: [PlayerStatsRepository],
})
export class PlayerStatsModule {}
