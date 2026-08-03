/** 3개 프로바이더 전략이 공통으로 반환하는 정규화된 프로필(F6-1). */
import type { OAuthProvider } from '../../generated/prisma/enums.js';

export interface NormalizedOAuthProfile {
  provider: OAuthProvider;
  /** 프로바이더가 발급하는 사용자 고유 id — 이메일은 바뀔 수 있어 식별자로 쓰지 않는다 */
  providerAccountId: string;
  email: string;
  name: string;
}
