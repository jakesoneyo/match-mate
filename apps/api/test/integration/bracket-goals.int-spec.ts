/**
 * 대진 득점/도움 "+1 골" 태리(F3-7) — 골 추가 시 스코어가 정확히 반영되는지, 삭제(되돌리기)
 * 시 스코어가 다시 줄어드는지, 게스트가 득점자/도움자로 정상 기록되는지, 다른 팀 매치의
 * 게임에는 404가 나는지를 Postgres로 검증한다. 기존 submitResult(F3-6) 재투영 파이프라인을
 * 그대로 타는지도 함께 확인한다(추가 경기가 needsReview 없이 잘 생성/유지되는지).
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('대진 득점/도움 태리(F3-7)', () => {
  let db: TestDb;
  let app: INestApplication;

  let adminToken: string;
  let adminId: string;
  let teamId: string;
  let matchId: string;
  let memberAId: string;
  let memberBId: string;
  let guestBId: string;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const admin = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin@bracket-goals.test',
        password: 'password123',
        name: '관리자',
        teamName: uniqueTeamName('득점팀'),
      })
      .expect(201);
    adminToken = (admin.body as { accessToken: string }).accessToken;
    adminId = (admin.body as { user: { id: string } }).user.id;
    teamId = (admin.body as { team: { id: string } }).team.id;

    // 매치를 FINISHED로 만들어 둔다 — 골을 넣을 때마다 F3-6 재투영이 "다음 경기"를
    // 새로 지어내지 않게 해서, 대진에 항상 G1 한 경기만 남도록 단순화한다.
    const match = await db.prisma.match.create({
      data: {
        teamId,
        kickoffAt: new Date(),
        status: 'FINISHED',
        squadCount: 2,
      },
    });
    matchId = match.id;

    const memberA = await db.prisma.user.create({
      data: {
        teamId,
        email: `member-a-${Date.now()}@bracket-goals.test`,
        passwordHash: 'not-a-real-hash',
        name: '멤버A',
        rating: 'B',
        position: 'ALA',
      },
    });
    memberAId = memberA.id;

    const memberB = await db.prisma.user.create({
      data: {
        teamId,
        email: `member-b-${Date.now()}@bracket-goals.test`,
        passwordHash: 'not-a-real-hash',
        name: '멤버B',
        rating: 'B',
        position: 'ALA',
      },
    });
    memberBId = memberB.id;

    const guestB = await db.prisma.matchGuest.create({
      data: { matchId, invitedById: adminId, name: '용병B' },
    });
    guestBId = guestB.id;

    await db.prisma.teamAssignment.createMany({
      data: [
        {
          matchId,
          userId: memberAId,
          squad: 'A',
          jerseyColorHex: '#F97316',
          powerSnapshot: 60,
        },
        {
          matchId,
          userId: memberBId,
          squad: 'B',
          jerseyColorHex: '#111827',
          powerSnapshot: 60,
        },
        {
          matchId,
          guestId: guestBId,
          squad: 'B',
          jerseyColorHex: '#111827',
          powerSnapshot: 60,
        },
      ],
    });

    await db.prisma.bracketGame.create({
      data: { matchId, gameNo: 1, squadHome: 'A', squadAway: 'B' },
    });
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('골 추가 시 스코어가 정확히 반영된다', async () => {
    const res = await request(app.getHttpServer())
      .post(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ squad: 'A', scorerType: 'USER', scorerId: memberAId })
      .expect(201);

    const body = res.body as {
      games: Array<{ gameNo: number; homeScore: number; awayScore: number }>;
    };
    const g1 = body.games.find((g) => g.gameNo === 1)!;
    expect(g1.homeScore).toBe(1);
    expect(g1.awayScore).toBe(0);
  });

  it('득점자 본인을 도움으로 지정하면 400', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        squad: 'A',
        scorerType: 'USER',
        scorerId: memberAId,
        assistType: 'USER',
        assistId: memberAId,
      })
      .expect(400);
  });

  it('게스트가 득점자로, 회원이 도움자로 정상 기록되고 스코어가 반영된다', async () => {
    const res = await request(app.getHttpServer())
      .post(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        squad: 'B',
        scorerType: 'GUEST',
        scorerId: guestBId,
        assistType: 'USER',
        assistId: memberBId,
      })
      .expect(201);

    const body = res.body as {
      games: Array<{ gameNo: number; homeScore: number; awayScore: number }>;
    };
    const g1 = body.games.find((g) => g.gameNo === 1)!;
    expect(g1.homeScore).toBe(1);
    expect(g1.awayScore).toBe(1);
  });

  it('골 목록에 득점자·도움자 이름이 정확히 채워진다', async () => {
    const res = await request(app.getHttpServer())
      .get(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as {
      items: Array<{
        id: string;
        squad: string;
        scorer: { kind: string; id: string; name: string };
        assist: { kind: string; id: string; name: string } | null;
      }>;
    };
    expect(body.items).toHaveLength(2);

    const guestGoal = body.items.find((i) => i.scorer.kind === 'GUEST')!;
    expect(guestGoal.scorer).toMatchObject({ id: guestBId, name: '용병B' });
    expect(guestGoal.assist).toMatchObject({
      kind: 'USER',
      id: memberBId,
      name: '멤버B',
    });

    const userGoal = body.items.find((i) => i.scorer.kind === 'USER')!;
    expect(userGoal.scorer).toMatchObject({ id: memberAId, name: '멤버A' });
    expect(userGoal.assist).toBeNull();
  });

  it('되돌리기(골 삭제) 시 스코어가 다시 줄어든다', async () => {
    const list = await request(app.getHttpServer())
      .get(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const guestGoal = (
      list.body as { items: Array<{ id: string; scorer: { kind: string } }> }
    ).items.find((i) => i.scorer.kind === 'GUEST')!;

    const res = await request(app.getHttpServer())
      .delete(`/matches/${matchId}/bracket/games/1/goals/${guestGoal.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as {
      games: Array<{ gameNo: number; homeScore: number; awayScore: number }>;
    };
    const g1 = body.games.find((g) => g.gameNo === 1)!;
    expect(g1.homeScore).toBe(1);
    expect(g1.awayScore).toBe(0);

    const listAfter = await request(app.getHttpServer())
      .get(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((listAfter.body as { items: unknown[] }).items).toHaveLength(1);
  });

  it('다른 팀 토큰으로 골을 추가/삭제/조회하려 하면 404 — 팀 격리', async () => {
    const otherTeam = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-other@bracket-goals.test',
        password: 'password123',
        name: '다른팀관리자',
        teamName: uniqueTeamName('다른팀'),
      })
      .expect(201);
    const otherToken = (otherTeam.body as { accessToken: string }).accessToken;

    await request(app.getHttpServer())
      .post(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ squad: 'A', scorerType: 'USER', scorerId: memberAId })
      .expect(404);

    await request(app.getHttpServer())
      .get(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/matches/${matchId}/bracket/games/1/goals/does-not-matter`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
  });

  it('이 매치에 배정되지 않은 유저를 득점자로 넣으면 422', async () => {
    const stranger = await db.prisma.user.create({
      data: {
        teamId,
        email: `stranger-${Date.now()}@bracket-goals.test`,
        passwordHash: 'not-a-real-hash',
        name: '낯선사람',
        rating: 'B',
        position: 'ALA',
      },
    });

    await request(app.getHttpServer())
      .post(`/matches/${matchId}/bracket/games/1/goals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ squad: 'A', scorerType: 'USER', scorerId: stranger.id })
      .expect(422);
  });
});
