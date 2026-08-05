/**
 * 시즌 득점왕 랭킹(F3-7 · `GET /rankings/goals`) — GameGoal을 scorerUserId/assistUserId
 * 기준으로 정확히 집계하고 goals desc·assists desc로 정렬되는지, from/to 기간 필터가
 * 실제로 다른 시기의 매치를 걸러내는지를 Postgres로 검증한다. 픽스처는 HTTP 대진 흐름을
 * 거치지 않고 `board-query-count.int-spec.ts`와 같은 방식으로 직접 심는다 —
 * 랭킹 집계 자체가 검증 대상이라 그 앞단(태리 UI)까지 왕복할 이유가 없다.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('시즌 득점왕 랭킹(F3-7)', () => {
  let db: TestDb;
  let app: INestApplication;

  let adminToken: string;
  let teamId: string;
  let p1Id: string; // 골 2 · 도움 1
  let p2Id: string; // 골 1 · 도움 0
  let p3Id: string; // 골 0 · 도움 1

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const admin = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin@goal-ranking.test',
        password: 'password123',
        name: '관리자',
        teamName: uniqueTeamName('득점왕팀'),
      })
      .expect(201);
    adminToken = (admin.body as { accessToken: string }).accessToken;
    teamId = (admin.body as { team: { id: string } }).team.id;

    const [p1, p2, p3] = await Promise.all([
      db.prisma.user.create({
        data: {
          teamId,
          email: `p1-${Date.now()}@goal-ranking.test`,
          passwordHash: 'not-a-real-hash',
          name: '득점왕후보1',
          rating: 'B',
          position: 'ALA',
        },
      }),
      db.prisma.user.create({
        data: {
          teamId,
          email: `p2-${Date.now()}@goal-ranking.test`,
          passwordHash: 'not-a-real-hash',
          name: '득점왕후보2',
          rating: 'B',
          position: 'ALA',
        },
      }),
      db.prisma.user.create({
        data: {
          teamId,
          email: `p3-${Date.now()}@goal-ranking.test`,
          passwordHash: 'not-a-real-hash',
          name: '어시스트만',
          rating: 'B',
          position: 'ALA',
        },
      }),
    ]);
    p1Id = p1.id;
    p2Id = p2.id;
    p3Id = p3.id;

    // 최근 매치 — 이번 시즌 집계 대상
    const recentMatch = await db.prisma.match.create({
      data: {
        teamId,
        kickoffAt: new Date(),
        status: 'FINISHED',
        squadCount: 2,
      },
    });
    const recentGame = await db.prisma.bracketGame.create({
      data: {
        matchId: recentMatch.id,
        gameNo: 1,
        squadHome: 'A',
        squadAway: 'B',
      },
    });

    // 아주 오래 전 매치 — from 필터로 제외될 대상(p2가 여기서도 득점하지만 걸러져야 한다)
    const oldMatch = await db.prisma.match.create({
      data: {
        teamId,
        kickoffAt: new Date('2000-01-01T00:00:00.000Z'),
        status: 'FINISHED',
        squadCount: 2,
      },
    });
    const oldGame = await db.prisma.bracketGame.create({
      data: {
        matchId: oldMatch.id,
        gameNo: 1,
        squadHome: 'A',
        squadAway: 'B',
      },
    });

    await db.prisma.gameGoal.createMany({
      data: [
        {
          gameId: recentGame.id,
          squad: 'A',
          scorerUserId: p1Id,
          assistUserId: p3Id,
        },
        { gameId: recentGame.id, squad: 'A', scorerUserId: p1Id },
        {
          gameId: recentGame.id,
          squad: 'B',
          scorerUserId: p2Id,
          assistUserId: p1Id,
        },
        { gameId: oldGame.id, squad: 'B', scorerUserId: p2Id },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('goals desc · assists desc로 정확히 집계·정렬된다(기간 지정 없음 = 전체 기간)', async () => {
    const res = await request(app.getHttpServer())
      .get('/rankings/goals')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as {
      items: Array<{
        rank: number;
        user: { id: string; name: string };
        goals: number;
        assists: number;
      }>;
    };

    const p1 = body.items.find((i) => i.user.id === p1Id)!;
    const p2 = body.items.find((i) => i.user.id === p2Id)!;
    const p3 = body.items.find((i) => i.user.id === p3Id)!;

    expect(p1).toMatchObject({ rank: 1, goals: 2, assists: 1 });
    // 전체 기간 조회이므로 옛 매치의 골까지 합쳐 2골이다
    expect(p2).toMatchObject({ goals: 2, assists: 0 });
    expect(p3).toMatchObject({ goals: 0, assists: 1 });
    // p1이 p2보다 순위가 높다(정렬 자체는 goals→assists 순 — 동률이면 뒤가 밀린다는 사실만 확인)
    expect(p1.rank).toBeLessThan(p2.rank);
  });

  it('from 기간 필터로 옛 매치의 골이 제외된다', async () => {
    const from = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const res = await request(app.getHttpServer())
      .get(`/rankings/goals?from=${from}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as {
      items: Array<{ user: { id: string }; goals: number; assists: number }>;
    };
    const p2 = body.items.find((i) => i.user.id === p2Id)!;
    // 최근 30일로 좁히면 옛 매치(2000년)의 골은 빠지고 최근 매치의 1골만 남는다
    expect(p2.goals).toBe(1);
  });
});
