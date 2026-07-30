import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MatchGateway } from './match.gateway';

@Module({
  imports: [AuthModule], // JwtService(같은 JWT_SECRET) 재사용 — 토큰 검증 로직을 두 번 만들지 않는다
  providers: [MatchGateway],
  exports: [MatchGateway],
})
export class RealtimeModule {}
