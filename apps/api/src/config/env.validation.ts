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
