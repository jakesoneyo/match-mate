/**
 * 팀 채팅 격리(F7 · NFR-P). `GET/POST /teams/me/chat`은 URL에 리소스 id가 없고 JWT의
 * teamId로만 스코프된다 — "남의 팀 채팅을 조회"할 경로 자체가 없다는 게 가장 강한 형태의
 * 격리다. 그래서 이 테스트는 "팀 B 토큰으로 팀 A 메시지가 절대 보이지 않는다"를
 * 실제 Postgres로 검증한다(격리가 목(mock) 레벨에서는 증명되지 않는다).
 */
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { createTestApp, uniqueTeamName } from './app-test-utils';
import { startTestDb, type TestDb } from './test-db';

describe('팀 채팅 격리(F7)', () => {
  let db: TestDb;
  let app: INestApplication;

  let teamAToken: string;
  let teamBToken: string;

  beforeAll(async () => {
    db = await startTestDb();
    app = await createTestApp(db.prisma);

    const teamA = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-a@chat.test',
        password: 'password123',
        name: '팀A관리자',
        teamName: uniqueTeamName('채팅팀A'),
      })
      .expect(201);
    teamAToken = (teamA.body as { accessToken: string }).accessToken;

    const teamB = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin-b@chat.test',
        password: 'password123',
        name: '팀B관리자',
        teamName: uniqueTeamName('채팅팀B'),
      })
      .expect(201);
    teamBToken = (teamB.body as { accessToken: string }).accessToken;

    await request(app.getHttpServer())
      .post('/teams/me/chat')
      .set('Authorization', `Bearer ${teamAToken}`)
      .send({ content: '팀A 전용 메시지 — 팀B가 보면 안 된다' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
    await db.teardown();
  });

  it('팀 B 토큰으로 채팅을 조회하면 팀 A의 메시지가 전혀 섞이지 않는다', async () => {
    const res = await request(app.getHttpServer())
      .get('/teams/me/chat')
      .set('Authorization', `Bearer ${teamBToken}`)
      .expect(200);

    const body = res.body as { items: Array<{ content: string }> };
    expect(body.items).toHaveLength(0);
  });

  it('팀 A 토큰으로 조회하면 방금 보낸 메시지가 보인다(대조군)', async () => {
    const res = await request(app.getHttpServer())
      .get('/teams/me/chat')
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);

    const body = res.body as { items: Array<{ content: string }> };
    expect(body.items).toHaveLength(1);
    expect(body.items[0].content).toBe('팀A 전용 메시지 — 팀B가 보면 안 된다');
  });

  it('팀 B가 메시지를 보내도 팀 A 채팅에는 나타나지 않는다', async () => {
    await request(app.getHttpServer())
      .post('/teams/me/chat')
      .set('Authorization', `Bearer ${teamBToken}`)
      .send({ content: '팀B 메시지' })
      .expect(201);

    const teamAView = await request(app.getHttpServer())
      .get('/teams/me/chat')
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
    const body = teamAView.body as { items: Array<{ content: string }> };
    expect(body.items.map((m) => m.content)).not.toContain('팀B 메시지');
  });

  it('커서 페이지네이션 — limit보다 메시지가 많으면 nextCursor가 채워지고, 이어서 과거 메시지를 더 받는다', async () => {
    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer())
        .post('/teams/me/chat')
        .set('Authorization', `Bearer ${teamAToken}`)
        .send({ content: `추가 메시지 ${i}` })
        .expect(201);
    }
    // 이 시점 팀A 메시지 총 4건(최초 1 + 방금 3) — limit=2로 페이지네이션
    const firstPage = await request(app.getHttpServer())
      .get('/teams/me/chat?limit=2')
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
    const firstBody = firstPage.body as {
      items: Array<{ content: string }>;
      nextCursor: string | null;
    };
    expect(firstBody.items).toHaveLength(2);
    expect(firstBody.nextCursor).toEqual(expect.any(String));

    const secondPage = await request(app.getHttpServer())
      .get(`/teams/me/chat?limit=2&cursor=${firstBody.nextCursor}`)
      .set('Authorization', `Bearer ${teamAToken}`)
      .expect(200);
    const secondBody = secondPage.body as {
      items: Array<{ content: string }>;
    };
    expect(secondBody.items).toHaveLength(2);

    // 두 페이지 합쳐 4건, 겹치지 않는다
    const allIds = [...firstBody.items, ...secondBody.items].map(
      (i) => i.content,
    );
    expect(new Set(allIds).size).toBe(4);
  });
});
