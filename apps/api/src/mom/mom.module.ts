import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { MomController } from './mom.controller';
import { MomService } from './mom.service';

@Module({
  imports: [RealtimeModule],
  controllers: [MomController],
  providers: [MomService],
  exports: [MomService],
})
export class MomModule {}
