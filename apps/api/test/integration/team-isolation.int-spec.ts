/**
 * 팀 격리(SC-10 · API.md 2-1) — 다른 팀 리소스는 403이 아니라 404를 반환한다(NFR-P2).
 * 진짜 Postgres가 아니면 의미 없는 것: 팀 스코프 `findFirst(+teamId)` 규약이 실제로
 * 다른 팀의 행을 걸러내는지는 목(mock) 레벨에서는 검증할 수 없다.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('팀 격리 — 다른 팀 리소스는 전부 404(SC-10)', () => {
  let db: TestDb;
  let app: INestApplication;

  let teamAToken: string;
  let teamBToken: string;
  let teamAMatchId: string;
  let teamAUserId: string;
  let teamAFeedbackId: string;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const teamA = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-a@team-isolation.test',
        password: 'password123',
        name: '팀A관리자',
        teamName: uniqueTeamName('팀A'),
      })
      .expect(201);
    teamAToken = (teamA.body as { accessToken: string }).accessToken;

    const teamB = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-b@team-isolation.test',
        password: 'password123',
        name: '팀B관리자',
        teamName: uniqueTeamName('팀B'),
      })
      .expect(201);
    teamBToken = (teamB.body as { accessToken: string }).accessToken;

    const match = await request(app.getHttpServer())
      .post('/matches')
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ kickoffAt: new Date(Date.now() + 86_400_000).toISOString() })
      .expect(201);
    teamAMatchId = (match.body as { id: string }).id;

    const members = await request(app.getHttpServer())
      .get('/teams/me/members')
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
    teamAUserId = (members.body as { members: Array<{ id: string }> })
      .members[0].id;

    const feedback = await request(app.getHttpServer())
      .post('/feedback')
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ title: '팀A 전용 피드백', content: '팀 B가 보면 안 된다' })
      .expect(201);
    teamAFeedbackId = (feedback.body as { id: string }).id;
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('팀 B 토큰으로 팀 A의 매치 board를 조회하면 404', async () => {
    await request(app.getHttpServer())
      .get(`/matches/${teamAMatchId}/board`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .expect(404);
  });

  it('팀 B 토큰으로 팀 A의 매치 상태를 변경하면 404(403 아님)', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/matches/${teamAMatchId}/status`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ status: 'LIVE' })
      .expect(404);
    expect((res.body as { code: string }).code).toBe('NOT_FOUND');
  });

  it('팀 B 토큰으로 팀 A 멤버를 수정하면 404', async () => {
    await request(app.getHttpServer())
      .patch(`/teams/me/members/${teamAUserId}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ rating: 'S' })
      .expect(404);
  });

  it('팀 B 토큰으로 팀 A 피드백 상태를 변경하면 404', async () => {
    await request(app.getHttpServer())
      .patch(`/feedback/${teamAFeedbackId}/status`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ status: 'DONE' })
      .expect(404);
  });

  it('팀 A 토큰으로는 정상적으로 자기 팀 리소스에 접근한다(대조군)', async () => {
    await request(app.getHttpServer())
      .get(`/matches/${teamAMatchId}/board`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
  });
});
