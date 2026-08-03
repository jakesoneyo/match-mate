import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { BracketController } from './bracket.controller';
import { BracketService } from './bracket.service';

@Module({
  imports: [RealtimeModule],
  controllers: [BracketController],
  providers: [BracketService],
})
export class BracketModule {}
