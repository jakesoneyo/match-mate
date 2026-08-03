/**
 * 네이버 OAuth2 전략(F6-1). 이메일 제공 여부는 스코프 파라미터가 아니라 네이버 개발자
 * 콘솔의 "제공 항목" 설정(이메일 필수/선택)으로 결정된다.
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-naver';
import { OAuthProvider } from '../../generated/prisma/enums.js';
import type { NormalizedOAuthProfile } from '../oauth/oauth-profile.interface';

@Injectable()
export class NaverOAuthStrategy extends PassportStrategy(Strategy, 'naver') {
  constructor(config: ConfigService) {
    super({
      clientID: config.getOrThrow<string>('NAVER_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('NAVER_CLIENT_SECRET'),
      callbackURL: `${config.get<string>('API_BASE_URL')}/auth/oauth/naver/callback`,
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): NormalizedOAuthProfile {
    const email = profile._json?.email;
    if (!email) {
      throw new Error('네이버 계정에서 이메일을 확인할 수 없습니다.');
    }
    return {
      provider: OAuthProvider.NAVER,
      providerAccountId: profile.id,
      email,
      name: profile.displayName || profile._json?.nickname || email,
    };
  }
}
