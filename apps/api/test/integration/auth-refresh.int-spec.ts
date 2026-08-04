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

describe('Auth refresh — 모바일 분기(X-Client-Type: mobile, 바디 기반)', () => {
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

  it('웹 회귀 확인: X-Client-Type 헤더 없이 register/login 호출하면 응답 바디에 refreshToken이 섞이지 않는다', async () => {
    const email = 'no-mobile-header@auth-refresh.test';
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email,
        password: 'password123',
        name: '웹회귀',
        teamName: uniqueTeamName('웹회귀팀'),
      })
      .expect(201);
    expect(registered.body).not.toHaveProperty('refreshToken');

    const loggedIn = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'password123' })
      .expect(200);
    expect(loggedIn.body).not.toHaveProperty('refreshToken');
  });

  it('모바일 register/login → 응답 바디에 refreshToken이 실려 온다', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Client-Type', 'mobile')
      .send({
        email: 'mobile-register@auth-refresh.test',
        password: 'password123',
        name: '모바일가입',
        teamName: uniqueTeamName('모바일팀'),
      })
      .expect(201);
    const body = res.body as { accessToken: string; refreshToken: string };
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.refreshToken).toEqual(expect.any(String));

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({
        email: 'mobile-register@auth-refresh.test',
        password: 'password123',
      })
      .expect(200);
    expect((loginRes.body as { refreshToken: string }).refreshToken).toEqual(
      expect.any(String),
    );
  });

  it('모바일 refresh: 바디 refreshToken으로 회전하면 새 accessToken+refreshToken을 받고, 회전 전 토큰 재사용은 여전히 TOKEN_REUSE_DETECTED(SC-14)', async () => {
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Client-Type', 'mobile')
      .send({
        email: 'mobile-rotate@auth-refresh.test',
        password: 'password123',
        name: '모바일회전',
        teamName: uniqueTeamName('모바일회전팀'),
      })
      .expect(201);
    const originalToken = (registered.body as { refreshToken: string })
      .refreshToken;

    const firstRefresh = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('X-Client-Type', 'mobile')
      .send({ refreshToken: originalToken })
      .expect(200);
    const rotated = firstRefresh.body as {
      accessToken: string;
      refreshToken: string;
    };
    expect(rotated.accessToken).toEqual(expect.any(String));
    expect(rotated.refreshToken).toEqual(expect.any(String));
    expect(rotated.refreshToken).not.toBe(originalToken);

    // 이미 회전(폐기)된 원본 토큰을 다시 제시 — 모바일 경로에서도 SC-14 계약이 깨지지 않는다
    const reuseAttempt = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('X-Client-Type', 'mobile')
      .send({ refreshToken: originalToken })
      .expect(401);
    expect((reuseAttempt.body as { code: string }).code).toBe(
      'TOKEN_REUSE_DETECTED',
    );
  });

  it('모바일 logout: 바디 refreshToken으로 실제 DB에서 revoke된다', async () => {
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Client-Type', 'mobile')
      .send({
        email: 'mobile-logout@auth-refresh.test',
        password: 'password123',
        name: '모바일로그아웃',
        teamName: uniqueTeamName('모바일로그아웃팀'),
      })
      .expect(201);
    const body = registered.body as {
      accessToken: string;
      refreshToken: string;
    };

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('X-Client-Type', 'mobile')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .send({ refreshToken: body.refreshToken })
      .expect(200);

    const row = await db.prisma.refreshToken.findFirst({
      where: { user: { email: 'mobile-logout@auth-refresh.test' } },
    });
    expect(row?.revokedAt).not.toBeNull();

    // 폐기된 토큰으로 refresh를 다시 시도하면 재사용 탐지(=이미 revoke된 게 실제로 반영됐다는 증거)
    const reuseAfterLogout = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('X-Client-Type', 'mobile')
      .send({ refreshToken: body.refreshToken })
      .expect(401);
    expect((reuseAfterLogout.body as { code: string }).code).toBe(
      'TOKEN_REUSE_DETECTED',
    );
  });
});
