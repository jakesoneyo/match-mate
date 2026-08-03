/**
 * 매치 보드 쿼리 수는 인원 수와 무관하게 고정된다(SC-21 · DATA-MODEL 6-1). Prisma의
 * `$on('query')` 이벤트로 실제 DB 왕복 횟수를 세어, 6명 매치와 18명 매치가 완전히 같은
 * 쿼리 수로 끝나는지 확인한다 — 목(mock) DB로는 이 불변식 자체를 검증할 수 없다.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { BoardService } from '../../src/matches/board.service';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { startTestDb, type TestDb } from './test-db';

describe('GET /matches/:id/board 쿼리 수 — 인원 수 무관 고정(SC-21)', () => {
  let db: TestDb;
  let teamId: string;

  beforeAll(async () => {
    db = await startTestDb();
    const team = await db.prisma.team.create({
      data: {
        name: '쿼리카운트팀',
        inviteCode: 'QRYCNT001',
        jerseys: {
          createMany: {
            data: [
              { squad: 'A', label: '주황', colorHex: '#F97316' },
              { squad: 'B', label: '검정', colorHex: '#111827' },
              { squad: 'C', label: '형광', colorHex: '#A3E635' },
            ],
          },
        },
      },
    });
    teamId = team.id;
  });

  afterAll(async () => {
    await db.teardown();
  });

  async function createMatchWithPlayers(n: number): Promise<string> {
    const match = await db.prisma.match.create({
      data: { teamId, kickoffAt: new Date(), status: 'SCHEDULED' },
    });
    const users: Array<{ id: string }> = [];
    for (let i = 0; i < n; i++) {
      const user = await db.prisma.user.create({
        data: {
          teamId,
          email: `q-${match.id}-${i}@query-count.test`,
          passwordHash: 'not-a-real-hash',
          name: `Q${i}`,
          rating: 'B',
          position: 'ALA',
        },
      });
      users.push(user);
    }
    await db.prisma.attendanceVote.createMany({
      data: users.map((u) => ({
        matchId: match.id,
        userId: u.id,
        status: 'GOING' as const,
      })),
    });
    await db.prisma.attendanceCheck.createMany({
      data: users.map((u) => ({
        matchId: match.id,
        userId: u.id,
        source: 'SELF' as const,
      })),
    });
    await db.prisma.teamAssignment.createMany({
      data: users.map((u, i) => ({
        matchId: match.id,
        userId: u.id,
        squad: i % 2 === 0 ? ('A' as const) : ('B' as const),
        jerseyColorHex: '#000000',
        powerSnapshot: 60,
      })),
    });
    return match.id;
  }

  /** 보드 조회 1회에 실제로 나가는 쿼리 수를 센다 — fixture 생성 쿼리와 섞이지 않게 별도 클라이언트를 쓴다 */
  async function countBoardQueries(matchId: string): Promise<number> {
    const adapter = new PrismaPg({
      connectionString: db.connectionString,
      max: 3,
    });
    const logged = new PrismaClient({
      adapter,
      log: [{ emit: 'event', level: 'query' }],
    });
    let count = 0;
    (
      logged as unknown as { $on: (event: 'query', cb: () => void) => void }
    ).$on('query', () => {
      count++;
    });

    const configStub = { getOrThrow: () => 'test-secret-not-a-real-one' };
    const boardService = new BoardService(logged as never, configStub as never);
    await boardService.getBoard(matchId, teamId, 'no-such-user');

    await logged.$disconnect();
    return count;
  }

  it('6명 매치와 18명 매치의 보드 조회 쿼리 수가 동일하다', async () => {
    const smallMatchId = await createMatchWithPlayers(6);
    const largeMatchId = await createMatchWithPlayers(18);

    const smallCount = await countBoardQueries(smallMatchId);
    const largeCount = await countBoardQueries(largeMatchId);

    console.log(
      `SC-21 실측: 6명 쿼리 수=${smallCount}, 18명 쿼리 수=${largeCount}`,
    );

    // SC-21의 본질은 "인원 수와 무관하게 고정"이다 — 정확한 쿼리 개수는 트랜잭션
    // 제어문(BEGIN/COMMIT)까지 세는 드라이버 어댑터의 로깅 방식에 따라 달라질 수 있어
    // 절대값을 못 박지 않는다(README에는 이 실측치를 그대로 증거로 남긴다 · DATA-MODEL 4-3).
    expect(smallCount).toBe(largeCount);
  });
});
