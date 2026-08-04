/**
 * 프로세스 환경변수 검증. 앱이 잘못된 설정으로 조용히 뜨는 것을 막는다 —
 * 필수 값이 비어 있으면 부팅 시점에 즉시 실패한다.
 */
import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(14),
  MOM_VOTE_SECRET: z.string().min(16),
  CORS_ORIGINS: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3000),
  TZ: z.string().default('UTC'),
  // F6 — 소셜 로그인. 값이 비어 있으면 해당 프로바이더 전략만 비활성화되고
  // 나머지(이메일/비밀번호, 다른 프로바이더)는 영향받지 않는다(auth.module.ts 참고).
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  KAKAO_CLIENT_ID: z.string().optional(),
  KAKAO_CLIENT_SECRET: z.string().optional(),
  NAVER_CLIENT_ID: z.string().optional(),
  NAVER_CLIENT_SECRET: z.string().optional(),
  // 이 API 자신의 공개 주소(OAuth 콜백 URL 조립용) · 로그인 성공 후 되돌아갈 프론트 주소.
  API_BASE_URL: z.string().default('http://localhost:3000'),
  WEB_APP_URL: z.string().default('http://localhost:5173'),
  // Expo 앱의 커스텀 URL 스킴 — OAuth 콜백을 딥링크로 되돌릴 때 쓴다(고정 문자열, 시크릿 아님)
  MOBILE_APP_SCHEME: z.string().default('matchmate'),
});

export type EnvConfig = z.infer<typeof envSchema>;

/** ConfigModule.forRoot({ validate })에 그대로 넘긴다 */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`환경변수 검증 실패 — ${details}`);
  }
  return result.data;
}
