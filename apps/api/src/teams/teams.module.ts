import { Module } from '@nestjs/common';
import { PlayerStatsModule } from '../stats/player-stats.module';
import { TeamsController } from './teams.controller';
import { TeamsService } from './teams.service';

@Module({
  imports: [PlayerStatsModule],
  controllers: [TeamsController],
  providers: [TeamsService],
})
export class TeamsModule {}
