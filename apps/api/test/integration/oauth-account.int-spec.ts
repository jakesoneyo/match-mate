/**
 * OAuthAccount unique 제약(F6, DATA-MODEL) — 목(mock) Prisma로는 실제 DB 유니크 인덱스가
 * 지켜지는지 증명할 수 없다. 두 제약을 실제 Postgres로 검증한다:
 *   1) (provider, providerAccountId) — 같은 프로바이더 계정이 두 유저에 중복 연동되지 않는다
 *   2) (userId, provider) — 한 유저가 같은 프로바이더를 두 번 연동하지 않는다
 * `AuthService.oauthLogin()`은 신규 연동 전에 항상 findUnique로 먼저 확인하므로 이 경로로는
 * 절대 중복 INSERT를 시도하지 않는다 — 아래는 그 방어선이 없다고 가정한 최후 방어선(DB) 검증이다.
 */
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';
import { OAuthProvider } from '../../src/generated/prisma/enums.js';

describe('OAuthAccount unique 제약(F6)', () => {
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

  it('(provider, providerAccountId) 조합이 겹치면 P2002', async () => {
    const team = await db.prisma.team.create({
      data: { name: uniqueTeamName('OAuth팀'), inviteCode: 'OAUTH001' },
    });
    const userA = await db.prisma.user.create({
      data: {
        teamId: team.id,
        email: 'oauth-a@oauth-account.test',
        passwordHash: null,
        name: '유저A',
        role: 'ADMIN',
      },
    });
    const userB = await db.prisma.user.create({
      data: {
        teamId: team.id,
        email: 'oauth-b@oauth-account.test',
        passwordHash: null,
        name: '유저B',
        role: 'MEMBER',
      },
    });

    await db.prisma.oAuthAccount.create({
      data: {
        userId: userA.id,
        provider: OAuthProvider.GOOGLE,
        providerAccountId: 'same-google-id',
      },
    });

    await expect(
      db.prisma.oAuthAccount.create({
        data: {
          userId: userB.id,
          provider: OAuthProvider.GOOGLE,
          providerAccountId: 'same-google-id',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('(userId, provider) 조합이 겹치면 P2002 — 한 유저가 같은 프로바이더를 두 번 연동 못 한다', async () => {
    const team = await db.prisma.team.create({
      data: { name: uniqueTeamName('OAuth팀2'), inviteCode: 'OAUTH002' },
    });
    const user = await db.prisma.user.create({
      data: {
        teamId: team.id,
        email: 'oauth-c@oauth-account.test',
        passwordHash: null,
        name: '유저C',
        role: 'ADMIN',
      },
    });

    await db.prisma.oAuthAccount.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.KAKAO,
        providerAccountId: 'kakao-id-1',
      },
    });

    await expect(
      db.prisma.oAuthAccount.create({
        data: {
          userId: user.id,
          provider: OAuthProvider.KAKAO,
          providerAccountId: 'kakao-id-2', // providerAccountId는 다르지만 (userId,provider)가 겹친다
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
