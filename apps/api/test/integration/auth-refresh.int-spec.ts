/**
 * Refresh 회전 + 재사용 탐지(SC-14 · ARCHITECTURE 3-2 · API.md 3장). 실제 DB가 있어야
 * 회전으로 생성된 새 행·재사용 시 패밀리 전체 폐기가 정말 반영되는지 확인할 수 있다.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

function extractRefreshCookie(setCookieHeader: string[] | undefined): string {
  const raw = (setCookieHeader ?? []).find((c) => c.startsWith('rt='));
  if (!raw) throw new Error('refresh 쿠키(rt)를 응답에서 찾지 못했습니다.');
  return raw.split(';')[0]; // "rt=<value>"만 남긴다
}

describe('Auth refresh — 회전 + 재사용 탐지(SC-14)', () => {
  let db: TestDb;
  let app: INestApplication;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('X-Client-Type 헤더 없이 refresh를 호출하면 400', async () => {
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'no-header@auth-refresh.test',
        password: 'password123',
        name: '헤더없음',
        teamName: uniqueTeamName('헤더팀'),
      })
      .expect(201);
    const cookie = extractRefreshCookie(
      registered.headers['set-cookie'] as unknown as string[] | undefined,
    );

    const res = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', cookie)
      .expect(400);
    expect((res.body as { code: string }).code).toBe('MISSING_CLIENT_TYPE');
  });

  it('정상 회전 성공 후, 낡은(회전 전) 토큰을 재사용하면 401 + 패밀리 전체가 폐기된다', async () => {
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'rotate@auth-refresh.test',
        password: 'password123',
        name: '회전테스트',
        teamName: uniqueTeamName('회전팀'),
      })
      .expect(201);
    const originalCookie = extractRefreshCookie(
      registered.headers['set-cookie'] as unknown as string[] | undefined,
    );

    // ① 정상 회전 — 새 access token + 새 refresh 쿠키를 받는다
    const firstRefresh = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('X-Client-Type', 'web')
      .set('Cookie', originalCookie)
      .expect(200);
    expect((firstRefresh.body as { accessToken: string }).accessToken).toEqual(
      expect.any(String),
    );
    const rotatedCookie = extractRefreshCookie(
      firstRefresh.headers['set-cookie'] as unknown as string[] | undefined,
    );
    expect(rotatedCookie).not.toBe(originalCookie);

    // ② 이미 회전(폐기)된 원래 토큰을 다시 제시 — 탈취 의심 신호로 처리되어야 한다
    const reuseAttempt = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('X-Client-Type', 'web')
      .set('Cookie', originalCookie)
      .expect(401);
    expect((reuseAttempt.body as { code: string }).code).toBe(
      'TOKEN_REUSE_DETECTED',
    );

    // ③ 재사용 탐지는 "패밀리 전체" 폐기다 — 회전으로 새로 발급된 토큰까지도 무효화된다.
    // (그 토큰도 이제 revokedAt이 찍혀 있으니 다시 제시하면 여전히 401이다 — 정확한
    // 에러 코드보다 "패밀리 전체가 실제로 revoked됐는가"가 SC-14의 본질이라 DB로 확인한다)
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('X-Client-Type', 'web')
      .set('Cookie', rotatedCookie)
      .expect(401);

    const familyTokens = await db.prisma.refreshToken.findMany({
      where: { user: { email: 'rotate@auth-refresh.test' } },
    });
    expect(familyTokens.length).toBeGreaterThanOrEqual(2);
    expect(familyTokens.every((t) => t.revokedAt !== null)).toBe(true);
  });
});
