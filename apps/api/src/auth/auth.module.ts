import { Module, type Provider } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OAuthStateService } from './oauth/oauth-state.service';
import {
  isOAuthProviderEnabled,
  type OAuthProviderName,
} from './oauth/oauth-provider.util';
import { RefreshTokenService } from './refresh-token.service';
import { GoogleOAuthStrategy } from './strategies/google-oauth.strategy';
import { JwtStrategy } from './strategies/jwt.strategy';
import { KakaoOAuthStrategy } from './strategies/kakao-oauth.strategy';
import { NaverOAuthStrategy } from './strategies/naver-oauth.strategy';

// ⭐ 키가 없는 프로바이더는 provider 배열에서 아예 빼서 Nest가 인스턴스화(=passport 등록)하지
// 않게 한다 — 나머지(이메일/비밀번호, 다른 프로바이더)는 이 조건과 무관하게 그대로 동작한다
// (PLAN F-2, `.env` 미설정 시에도 빌드·기존 로그인이 깨지면 안 된다).
const OAUTH_STRATEGIES: Record<OAuthProviderName, Provider> = {
  google: GoogleOAuthStrategy,
  kakao: KakaoOAuthStrategy,
  naver: NaverOAuthStrategy,
};
const enabledOAuthStrategies = (
  Object.entries(OAUTH_STRATEGIES) as [OAuthProviderName, Provider][]
)
  .filter(([provider]) => isOAuthProviderEnabled(provider))
  .map(([, strategy]) => strategy);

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
  providers: [
    AuthService,
    RefreshTokenService,
    OAuthStateService,
    JwtStrategy,
    ...enabledOAuthStrategies,
  ],
  exports: [JwtModule, RefreshTokenService],
})
export class AuthModule {}
