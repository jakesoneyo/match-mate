/**
 * 카카오 OAuth2 전략(F6-1). 이메일은 `kakao_account.email`에 있고, 카카오 개발자 콘솔에서
 * "카카오계정(이메일)" 동의항목을 활성화해야 값이 내려온다(비활성 시 undefined).
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-kakao';
import { OAuthProvider } from '../../generated/prisma/enums.js';
import type { NormalizedOAuthProfile } from '../oauth/oauth-profile.interface';

interface KakaoAccountJson {
  kakao_account?: { email?: string };
}

@Injectable()
export class KakaoOAuthStrategy extends PassportStrategy(Strategy, 'kakao') {
  constructor(config: ConfigService) {
    super({
      clientID: config.getOrThrow<string>('KAKAO_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('KAKAO_CLIENT_SECRET'),
      callbackURL: `${config.get<string>('API_BASE_URL')}/auth/oauth/kakao/callback`,
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): NormalizedOAuthProfile {
    const email = (profile._json as KakaoAccountJson)?.kakao_account?.email;
    if (!email) {
      throw new Error('카카오 계정에서 이메일 동의를 확인할 수 없습니다.');
    }
    return {
      provider: OAuthProvider.KAKAO,
      providerAccountId: String(profile.id),
      email,
      name: profile.displayName || email,
    };
  }
}
