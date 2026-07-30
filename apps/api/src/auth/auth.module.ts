import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RefreshTokenService } from './refresh-token.service';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        // JWT_ACCESS_TTL은 "15m" 같은 사람이 읽는 문자열이라 ms 라이브러리의 리터럴 타입과
        // 정확히 맞지 않는다 — 값 자체는 jsonwebtoken이 런타임에 그대로 파싱한다.
        signOptions: {
          expiresIn: config.get<string>('JWT_ACCESS_TTL', '15m') as never,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, RefreshTokenService, JwtStrategy],
  exports: [JwtModule, RefreshTokenService],
})
export class AuthModule {}
