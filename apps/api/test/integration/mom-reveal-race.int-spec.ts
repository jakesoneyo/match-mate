/**
 * MOM 개봉 멱등성(SC-13 · API.md 9장). "마지막 투표"와 "스케줄러"가 거의 동시에
 * `tryReveal()`을 호출해도 조건부 UPDATE가 1행만 반환한 쪽만 실제로 개봉을 수행해야 한다.
 * 목(mock) DB로는 `UPDATE ... WHERE momStatus='OPEN'`의 원자성을 검증할 수 없다.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { MomService } from '../../src/mom/mom.service';
import { MatchGateway } from '../../src/realtime/match.gateway';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('MOM 개봉 경합 — 마지막 투표 vs 스케줄러(SC-13)', () => {
  let db: TestDb;
  let app: INestApplication;
  let matchId: string;
  let lastVoterToken: string;
  let targetId: string;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const admin = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin@mom-race.test',
        password: 'password123',
        name: '관리자',
        teamName: uniqueTeamName('MOM경합팀'),
      })
      .expect(201);
    const adminToken = (admin.body as { accessToken: string }).accessToken;
    const adminId = (admin.body as { user: { id: string } }).user.id;
    targetId = adminId;

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const inviteCode = (me.body as { team: { inviteCode: string } }).team
      .inviteCode;

    const voterIds: string[] = [];
    const voterTokens: string[] = [];
    for (let i = 0; i < 2; i++) {
      const voter = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: `voter${i}@mom-race.test`,
          password: 'password123',
          name: `투표자${i}`,
          inviteCode,
        })
        .expect(201);
      voterIds.push((voter.body as { user: { id: string } }).user.id);
      voterTokens.push((voter.body as { accessToken: string }).accessToken);
    }

    const match = await request(app.getHttpServer())
      .post('/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ kickoffAt: new Date(Date.now() - 3_600_000).toISOString() })
      .expect(201);
    matchId = (match.body as { id: string }).id;

    await request(app.getHttpServer())
      .patch(`/matches/${matchId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'LIVE' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/matches/${matchId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'FINISHED' })
      .expect(200);

    await db.prisma.attendanceCheck.createMany({
      data: [adminId, ...voterIds].map((userId) => ({
        matchId,
        userId,
        source: 'SELF' as const,
      })),
    });

    // 3명 중 2명은 미리 투표해 두고, 마지막 1명만 남겨 "마지막 투표" 경합 시나리오를 만든다
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mom/vote`)
      .set('Authorization', `Bearer ${voterTokens[0]}`)
      .send({ targetId })
      .expect(201);
    lastVoterToken = voterTokens[1];
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('마지막 투표(HTTP)와 스케줄러(tryReveal 직접 호출)가 동시에 개봉을 시도해도 결과는 1세트, emit도 1회', async () => {
    const momService = app.get(MomService);
    const gateway = app.get(MatchGateway);
    const emitSpy = jest.spyOn(gateway, 'emitMomRevealed');

    await Promise.all([
      request(app.getHttpServer())
        .post(`/matches/${matchId}/mom/vote`)
        .set('Authorization', `Bearer ${lastVoterToken}`)
        .send({ targetId }),
      momService.tryReveal(matchId),
    ]);

    const awards = await db.prisma.momAward.findMany({ where: { matchId } });
    expect(awards).toHaveLength(1);
    expect(awards[0].userId).toBe(targetId);
    expect(awards[0].voteCount).toBe(2);

    const match = await db.prisma.match.findUniqueOrThrow({
      where: { id: matchId },
    });
    expect(match.momStatus).toBe('REVEALED');

    expect(emitSpy).toHaveBeenCalledTimes(1);
  });
});
