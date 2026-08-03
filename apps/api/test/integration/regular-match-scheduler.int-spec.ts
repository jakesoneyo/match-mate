/**
 * 정기 매치 자동 생성 멱등성(SC-20 · API.md 5장 · F1-1). `createMany({skipDuplicates})`와
 * `UNIQUE(teamId, kickoffAt)`가 이중으로 중복을 막는지는 실제 DB 제약이 있어야 확인된다.
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { MatchesService } from '../../src/matches/matches.service';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('정기 매치 스케줄러 — 두 번 실행해도 중복 생성 없음(SC-20)', () => {
  let db: TestDb;
  let app: INestApplication;
  let teamId: string;
  let adminToken: string;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const admin = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin@scheduler.test',
        password: 'password123',
        name: '관리자',
        teamName: uniqueTeamName('정기팀'),
      })
      .expect(201);
    adminToken = (admin.body as { accessToken: string }).accessToken;
    teamId = (admin.body as { team: { id: string } }).team.id;

    // 오늘 요일을 정기 일정으로 등록해 향후 14일 창 안에 최소 1건은 후보에 걸리게 한다
    const todayWeekday = new Date().getDay();
    await request(app.getHttpServer())
      .patch('/teams/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        regular: {
          weekday: todayWeekday,
          time: '20:00',
          venueName: '테스트구장',
          venueAddress: '테스트주소',
        },
      })
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('두 번 연달아 실행해도 같은 팀의 매치 행 수가 늘어나지 않는다', async () => {
    const matchesService = app.get(MatchesService);

    await matchesService.ensureRegularMatches();
    const afterFirst = await db.prisma.match.count({ where: { teamId } });
    expect(afterFirst).toBeGreaterThan(0);

    await matchesService.ensureRegularMatches();
    const afterSecond = await db.prisma.match.count({ where: { teamId } });

    expect(afterSecond).toBe(afterFirst);
  });
});
