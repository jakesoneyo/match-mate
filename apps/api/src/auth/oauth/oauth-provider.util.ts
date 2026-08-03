/**
 * F6 프로바이더 활성화 판정. `.env`에 클라이언트 키가 없으면 해당 프로바이더 전략만
 * 비활성화되고 나머지(이메일/비밀번호, 다른 프로바이더)는 영향받지 않는다(PLAN F-2).
 *
 * 이 파일 상단의 `dotenv/config`가 다른 모듈의 import 순서와 무관하게 이 파일이 스스로
 * process.env를 채워둔다 — `realtime/match.gateway.ts`의 CORS 화이트리스트와 같은 패턴.
 * `auth.module.ts`가 providers 배열을 조립하는 시점(=이 파일이 import되는 시점)에
 * ConfigService(DI)는 아직 쓸 수 없으므로 process.env를 직접 읽는다.
 */
import 'dotenv/config';

export const OAUTH_PROVIDERS = ['google', 'kakao', 'naver'] as const;
export type OAuthProviderName = (typeof OAUTH_PROVIDERS)[number];

const ENV_KEYS: Record<OAuthProviderName, [string, string]> = {
  google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  kakao: ['KAKAO_CLIENT_ID', 'KAKAO_CLIENT_SECRET'],
  naver: ['NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET'],
};

export function isOAuthProviderName(value: string): value is OAuthProviderName {
  return (OAUTH_PROVIDERS as readonly string[]).includes(value);
}

/** 이 프로바이더의 clientId/secret이 `.env`에 둘 다 채워져 있는지(= 전략이 등록됐는지) */
export function isOAuthProviderEnabled(provider: OAuthProviderName): boolean {
  const [idKey, secretKey] = ENV_KEYS[provider];
  return Boolean(process.env[idKey] && process.env[secretKey]);
}
