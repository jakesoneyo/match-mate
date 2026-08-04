/**
 * 회비 장부 팀 격리(F8 · NFR-P) — 다른 팀 데이터는 절대 섞이지 않고, 다른 팀 userId를
 * 대상으로 한 토글은 404다. 12개월 그리드 형태와 upsert/delete 멱등성도 실제 Postgres로
 * 검증한다(팀 스코프 `findFirst(+teamId)` 규약은 목 레벨에서 증명되지 않는다).
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('회비 장부 격리·계약(F8)', () => {
  let db: TestDb;
  let app: INestApplication;

  let teamAToken: string;
  let teamBToken: string;
  let teamAAdminId: string;
  let teamBAdminId: string;
  const year = new Date().getUTCFullYear();
  const yearMonth = `${year}-01`;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const teamA = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-a@dues.test',
        password: 'password123',
        name: '팀A관리자',
        teamName: uniqueTeamName('회비팀A'),
      })
      .expect(201);
    teamAToken = (teamA.body as { accessToken: string }).accessToken;
    teamAAdminId = (teamA.body as { user: { id: string } }).user.id;

    const teamB = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-b@dues.test',
        password: 'password123',
        name: '팀B관리자',
        teamName: uniqueTeamName('회비팀B'),
      })
      .expect(201);
    teamBToken = (teamB.body as { accessToken: string }).accessToken;
    teamBAdminId = (teamB.body as { user: { id: string } }).user.id;
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('GET 응답은 12개월 전체 키를 가진 그리드 형태다', async () => {
    const res = await request(app.getHttpServer())
      .get(`/teams/me/dues?year=${year}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);

    const body = res.body as {
      year: number;
      monthlyAmount: number;
      members: Array<{ payments: Record<string, unknown> }>;
    };
    expect(body.year).toBe(year);
    expect(body.monthlyAmount).toBe(30000);
    expect(Object.keys(body.members[0].payments)).toHaveLength(12);
    expect(body.members[0].payments[yearMonth]).toBeNull();
  });

  it('paid:true → GET에 반영되고, 다른 팀에는 섞이지 않는다', async () => {
    await request(app.getHttpServer())
      .put(`/teams/me/dues/${teamAAdminId}/${yearMonth}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ paid: true })
      .expect(200);

    const teamAView = await request(app.getHttpServer())
      .get(`/teams/me/dues?year=${year}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
    const aBody = teamAView.body as {
      members: Array<{
        user: { id: string };
        payments: Record<string, unknown>;
        totalPaid: number;
      }>;
    };
    const aMember = aBody.members.find((m) => m.user.id === teamAAdminId)!;
    expect(aMember.payments[yearMonth]).toMatchObject({ amount: 30000 });
    expect(aMember.totalPaid).toBe(30000);

    const teamBView = await request(app.getHttpServer())
      .get(`/teams/me/dues?year=${year}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .expect(200);
    const bBody = teamBView.body as {
      members: Array<{ user: { id: string }; totalPaid: number }>;
    };
    // 팀 B 그리드에는 팀A 관리자 자체가 나타나지 않는다(팀 스코프)
    expect(
      bBody.members.find((m) => m.user.id === teamAAdminId),
    ).toBeUndefined();
    expect(bBody.members.every((m) => m.totalPaid === 0)).toBe(true);
  });

  it('paid:false → 행이 삭제되고 GET에서 null로 돌아온다', async () => {
    await request(app.getHttpServer())
      .put(`/teams/me/dues/${teamAAdminId}/${yearMonth}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ paid: false })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get(`/teams/me/dues?year=${year}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
    const body = res.body as {
      members: Array<{
        user: { id: string };
        payments: Record<string, unknown>;
      }>;
    };
    const member = body.members.find((m) => m.user.id === teamAAdminId)!;
    expect(member.payments[yearMonth]).toBeNull();
  });

  it('이미 없는 행에 paid:false를 다시 보내도 200(멱등)', async () => {
    await request(app.getHttpServer())
      .put(`/teams/me/dues/${teamAAdminId}/${yearMonth}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ paid: false })
      .expect(200);
  });

  it('팀 B 토큰으로 팀 A 관리자의 회비를 토글하면 404', async () => {
    await request(app.getHttpServer())
      .put(`/teams/me/dues/${teamAAdminId}/${yearMonth}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ paid: true })
      .expect(404);
  });

  it('amount 없이 재호출하면 기존 amount를 덮어쓰지 않는다', async () => {
    await request(app.getHttpServer())
      .put(`/teams/me/dues/${teamBAdminId}/${yearMonth}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ paid: true, amount: 12000 })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/teams/me/dues/${teamBAdminId}/${yearMonth}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ paid: true })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get(`/teams/me/dues?year=${year}`)
      .set('Authorization', `Bearer ${teamBToken}`)
      .expect(200);
    const body = res.body as {
      members: Array<{
        user: { id: string };
        payments: Record<string, { amount: number } | null>;
      }>;
    };
    const member = body.members.find((m) => m.user.id === teamBAdminId)!;
    expect(member.payments[yearMonth]).toMatchObject({ amount: 12000 });
  });
});
