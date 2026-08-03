/**
 * 구글 OAuth2 전략(F6-1). `.env`에 GOOGLE_CLIENT_ID/SECRET이 없으면 이 프로바이더는
 * `auth.module.ts`가 아예 providers 배열에 넣지 않는다 — 클래스 자체는 항상 존재하되
 * 인스턴스화(=passport 등록)만 조건부다.
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-google-oauth20';
import { OAuthProvider } from '../../generated/prisma/enums.js';
import type { NormalizedOAuthProfile } from '../oauth/oauth-profile.interface';

@Injectable()
export class GoogleOAuthStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(config: ConfigService) {
    super({
      clientID: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      callbackURL: `${config.get<string>('API_BASE_URL')}/auth/oauth/google/callback`,
      scope: ['profile', 'email'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): NormalizedOAuthProfile {
    const email = profile.emails?.[0]?.value;
    if (!email) {
      // 이메일 스코프 동의를 거부한 경우 — F6은 이메일을 식별/충돌판정에 쓰므로 필수다
      throw new Error('구글 프로필에 이메일이 없습니다.');
    }
    return {
      provider: OAuthProvider.GOOGLE,
      providerAccountId: profile.id,
      email,
      name: profile.displayName || email,
    };
  }
}
