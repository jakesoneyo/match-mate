/**
 * 카카오 OAuth2 전략(F6-1). 이메일은 `kakao_account.email`에 있고, 카카오 개발자 콘솔에서
 * "카카오계정(이메일)" 동의항목을 활성화해야 값이 내려온다 — 근데 이 항목은 카카오 비즈
 * 채널/사업자 인증이 있어야 켤 수 있어서(개인 앱은 "설정" 버튼조차 없음), 여기선 이메일이
 * 없으면 막는 대신 `providerAccountId` 기반 placeholder 이메일로 계정을 만든다.
 *
 * 트레이드오프: 이 placeholder 이메일은 실제 이메일이 아니므로, 같은 사람이 나중에 진짜
 * 이메일로 비밀번호 가입을 해도 F6-5(이메일 중복 감지)가 카카오 계정과는 연결짓지 못한다.
 * 계정 연동 UI는 이 프로젝트가 처음부터 범위에서 뺀 기능(SPEC 2-7)이라, 이 한계를 안고
 * 가는 쪽을 선택했다 — 팀 내부 테스트 용도로는 충분하다.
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
    const email =
      (profile._json as KakaoAccountJson)?.kakao_account?.email ??
      `kakao_${profile.id}@kakao.matchmate.local`;
    return {
      provider: OAuthProvider.KAKAO,
      providerAccountId: String(profile.id),
      email,
      name: profile.displayName || email,
    };
  }
}
