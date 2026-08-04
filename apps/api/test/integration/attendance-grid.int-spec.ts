/**
 * 출석 현황 그리드 팀 격리(F8-e · NFR-P) — `GET /rankings/attendance-grid`가 실제
 * `AttendanceCheck` 데이터를 팀 스코프로만 집계하는지 Postgres로 검증한다.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('출석 현황 그리드 격리(F8-e)', () => {
  let db: TestDb;
  let app: INestApplication;

  let teamAToken: string;
  let teamBToken: string;
  let teamAAdminId: string;
  let teamAMatchId: string;
  const year = new Date().getUTCFullYear();

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const teamA = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-a@attendance-grid.test',
        password: 'password123',
        name: '팀A관리자',
        teamName: uniqueTeamName('출석표팀A'),
      })
      .expect(201);
    teamAToken = (teamA.body as { accessToken: string }).accessToken;
    teamAAdminId = (teamA.body as { user: { id: string } }).user.id;

    const teamB = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-b@attendance-grid.test',
        password: 'password123',
        name: '팀B관리자',
        teamName: uniqueTeamName('출석표팀B'),
      })
      .expect(201);
    teamBToken = (teamB.body as { accessToken: string }).accessToken;

    // 이번 해 1월 중 킥오프인 지난 매치를 만들고 팀A 관리자가 직접 체크인한다
    const kickoffAt = new Date(Date.UTC(year, 0, 7, 11, 0, 0)).toISOString();
    const match = await request(app.getHttpServer())
      .post('/matches')
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ kickoffAt })
      .expect(201);
    teamAMatchId = (match.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/matches/${teamAMatchId}/checkin`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ source: 'SELF' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('팀 A 관리자의 체크인이 그리드에 정확히 반영된다', async () => {
    const res = await request(app.getHttpServer())
      .get(`/rankings/attendance-grid?year=${year}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);

    const body = res.body as {
      matches: Array<{ id: string }>;
      members: Array<{
        user: { id: string };
        checkedMatchIds: string[];
        total: number;
      }>;
    };
    expect(body.matches.map((m) => m.id)).toContain(teamAMatchId);
    const admin = body.members.find((m) => m.user.id === teamAAdminId)!;
    expect(admin.checkedMatchIds).toContain(teamAMatchId);
    expect(admin.total).toBe(1);
  });

  it('팀 B 토큰으로 조회하면 팀 A의 매치·체크인이 전혀 보이지 않는다', async () => {
    const res = await request(app.getHttpServer())
      .get(`/rankings/attendance-grid?year=${year}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .expect(200);

    const body = res.body as {
      matches: Array<{ id: string }>;
      members: Array<{ user: { id: string }; total: number }>;
    };
    expect(body.matches.map((m) => m.id)).not.toContain(teamAMatchId);
    expect(
      body.members.find((m) => m.user.id === teamAAdminId),
    ).toBeUndefined();
  });
});
