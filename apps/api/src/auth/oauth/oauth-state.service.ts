/**
 * OAuth `state` 파라미터 서명·검증(F6-3). 콜백까지 들고 가야 하는 가입 의도(초대코드/새팀이름)를
 * 위조 불가능하게 실어 보낸다 — invite code 자체는 원래도 공개 파라미터이므로 이건 무결성
 * 보장이지 비밀 보호가 아니다(SPEC 2-5b 설계 메모).
 *
 * 별도 secret을 새로 만들지 않고 기존 access-token용 `JwtService`(JWT_SECRET)를 재사용한다 —
 * 새 env·config 표면을 늘리지 않기 위해서다(ponytail). 이 토큰이 실수로 access token처럼
 * 쓰이는 걸 막기 위해 `purpose` 마커를 넣고, `JwtStrategy.validate()`가 `sub`가 없는 payload를
 * 거부하도록 방어해 뒀다(auth/strategies/jwt.strategy.ts).
 */
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppException } from '../../common/exceptions/app.exception';

export type OAuthIntent = 'join' | 'create' | 'login';

export interface OAuthStatePayload {
  purpose: 'oauth_state';
  intent: OAuthIntent;
  inviteCode?: string;
  teamName?: string;
  /** 콜백을 웹 페이지로 보낼지 앱 딥링크로 보낼지 — state가 서명되므로 위조 불가능하게 들고 간다 */
  client?: 'web' | 'mobile';
}

const STATE_TTL = '5m';

@Injectable()
export class OAuthStateService {
  constructor(private readonly jwt: JwtService) {}

  sign(payload: Omit<OAuthStatePayload, 'purpose'>): string {
    return this.jwt.sign(
      { purpose: 'oauth_state', ...payload },
      { expiresIn: STATE_TTL },
    );
  }

  /** @throws AppException 400 `INVALID_OAUTH_STATE` — 서명 위조·만료·형식 불일치 */
  verify(state: string | undefined): OAuthStatePayload {
    if (!state) {
      throw new AppException(
        400,
        'INVALID_OAUTH_STATE',
        '유효하지 않은 state 파라미터입니다.',
      );
    }
    try {
      const payload = this.jwt.verify<OAuthStatePayload>(state);
      if (payload.purpose !== 'oauth_state') {
        throw new Error('unexpected token purpose');
      }
      return payload;
    } catch {
      throw new AppException(
        400,
        'INVALID_OAUTH_STATE',
        '유효하지 않거나 만료된 state 파라미터입니다.',
      );
    }
  }
}
