/**
 * MOM 비식별화 + 1인 1표(SC-11 · SC-12 · API.md 9장). 진짜 Postgres가 아니면 의미 없는 것:
 * ① `mom_votes` 테이블에 투표자를 특정할 컬럼이 실제로 없는지(정보 스키마 조회),
 * ② 동시 요청 2건 중 DB UNIQUE 제약이 정확히 1건만 통과시키는지(경합 조건).
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('MOM 비식별화 + 1인 1표(SC-11 · SC-12)', () => {
  let db: TestDb;
  let app: INestApplication;
  let voterToken: string;
  let matchId: string;
  let targetId: string;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const admin = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin@mom-anon.test',
        password: 'password123',
        name: '관리자',
        teamName: uniqueTeamName('MOM팀'),
      })
      .expect(201);
    const adminToken = (admin.body as { accessToken: string }).accessToken;
    const adminId = (admin.body as { user: { id: string } }).user.id;

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const inviteCode = (me.body as { team: { inviteCode: string } }).team
      .inviteCode;

    const voter = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'voter@mom-anon.test',
        password: 'password123',
        name: '투표자',
        inviteCode,
      })
      .expect(201);
    voterToken = (voter.body as { accessToken: string }).accessToken;
    const voterId = (voter.body as { user: { id: string } }).user.id;
    targetId = adminId;

    const match = await request(app.getHttpServer())
      .post('/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ kickoffAt: new Date(Date.now() - 3_600_000).toISOString() })
      .expect(201);
    matchId = (match.body as { id: string }).id;

    // 상태 전이 규칙(SCHEDULED→LIVE→FINISHED)을 그대로 태우고, 출석 체크만 직접 심는다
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
      data: [
        { matchId, userId: adminId, source: 'SELF' },
        { matchId, userId: voterId, source: 'SELF' },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('mom_votes 테이블에는 투표자를 특정할 컬럼이 없다(voter_hash·target_id·match_id뿐)', async () => {
    const columns = await db.prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name FROM information_schema.columns
       WHERE table_name = 'mom_votes'
    `;
    // 개별 컬럼에는 @map를 쓰지 않아 Prisma 필드명(camelCase)이 그대로 컬럼명이 된다
    // (테이블명만 `@@map("mom_votes")`로 스네이크케이스) — DATA-MODEL 2장 스키마 그대로다.
    const names = columns.map((c) => c.column_name);
    expect(names).toEqual(
      expect.arrayContaining([
        'id',
        'matchId',
        'voterHash',
        'targetId',
        'createdAt',
      ]),
    );
    expect(names).not.toEqual(expect.arrayContaining(['userId']));
    expect(names).not.toEqual(expect.arrayContaining(['voterId']));
  });

  it('동시에 같은 사람이 두 번 투표 요청을 보내면 1건만 성공하고 나머지는 409', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post(`/matches/${matchId}/mom/vote`)
        .set('Authorization', `Bearer ${voterToken}`)
        .send({ targetId });

    const [first, second] = await Promise.all([attempt(), attempt()]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);

    const voteCount = await db.prisma.momVote.count({ where: { matchId } });
    expect(voteCount).toBe(1);
  });
});
