/**
 * BracketService.submitResult — F3-6 정정 로직(PLAN C-6).
 * G1을 정정(A승 → B승)했을 때: ① 아직 스코어가 없던 프런티어(G4)는 삭제 후 새 프로젝션으로
 * 교체되고, ② 이미 스코어가 있는 G2·G3는 조합이 어긋나므로 스코어를 보존한 채
 * needsReview=true만 세팅된다(삭제되지 않는다).
 */
import type { BracketUpdatedPayload } from '@match-mate/shared';
import { BracketService } from './bracket.service';

/** `jest.fn()`은 인자 타입이 `any`라 직접 인덱싱하면 unsafe-member-access에 걸린다 — 한 번에 캐스팅한다 */
function firstEmittedPayload(emitMock: jest.Mock): BracketUpdatedPayload {
  const calls = emitMock.mock.calls as [BracketUpdatedPayload][];
  return calls[0][0];
}

interface FakeRow {
  id: string;
  matchId: string;
  gameNo: number;
  squadHome: string;
  squadAway: string;
  homeScore: number | null;
  awayScore: number | null;
  winnerSquad: string | null;
  needsReview: boolean;
  playedAt: Date | null;
}

function row(
  gameNo: number,
  squadHome: string,
  squadAway: string,
  homeScore: number | null = null,
  awayScore: number | null = null,
  winnerSquad: string | null = null,
): FakeRow {
  return {
    id: `g${gameNo}`,
    matchId: 'm1',
    gameNo,
    squadHome,
    squadAway,
    homeScore,
    awayScore,
    winnerSquad,
    needsReview: false,
    playedAt: null,
  };
}

/**
 * 실제 트랜잭션 격리는 필요 없다 — `bracketGame` 배열 하나를 tx/prisma가 공유하는
 * 최소 인메모리 스텁으로, 정정 알고리즘이 만드는 최종 행 상태만 검증한다.
 */
function buildPrismaMock(initialRows: FakeRow[], matchStatus = 'LIVE') {
  const rows: FakeRow[] = [...initialRows];
  const match = {
    id: 'm1',
    teamId: 't1',
    squadCount: 3,
    status: matchStatus,
  };

  const bracketGameApi = {
    findFirst: jest.fn(
      ({ where }: { where: { matchId: string; gameNo: number } }) =>
        Promise.resolve(
          rows.find(
            (r) => r.matchId === where.matchId && r.gameNo === where.gameNo,
          ) ?? null,
        ),
    ),
    findMany: jest.fn(
      ({
        where,
        orderBy,
      }: {
        where: { matchId: string };
        orderBy?: { gameNo: 'asc' };
      }) => {
        let result = rows.filter((r) => r.matchId === where.matchId);
        if (orderBy?.gameNo === 'asc') {
          result = [...result].sort((a, b) => a.gameNo - b.gameNo);
        }
        return Promise.resolve(result);
      },
    ),
    update: jest.fn(
      ({ where, data }: { where: { id: string }; data: Partial<FakeRow> }) => {
        const target = rows.find((r) => r.id === where.id);
        if (!target) throw new Error(`row not found: ${where.id}`);
        Object.assign(target, data);
        return Promise.resolve(target);
      },
    ),
    create: jest.fn(({ data }: { data: Partial<FakeRow> }) => {
      const created: FakeRow = {
        id: `g${data.gameNo}`,
        matchId: 'm1',
        gameNo: data.gameNo as number,
        squadHome: data.squadHome as string,
        squadAway: data.squadAway as string,
        homeScore: data.homeScore ?? null,
        awayScore: data.awayScore ?? null,
        winnerSquad: (data.winnerSquad as string | null) ?? null,
        needsReview: data.needsReview ?? false,
        playedAt: data.playedAt ?? null,
      };
      rows.push(created);
      return Promise.resolve(created);
    }),
    delete: jest.fn(({ where }: { where: { id: string } }) => {
      const idx = rows.findIndex((r) => r.id === where.id);
      const [removed] = rows.splice(idx, 1);
      return Promise.resolve(removed);
    }),
  };

  const matchApi = {
    findFirst: jest.fn(() => Promise.resolve(match)),
    update: jest.fn(() => Promise.resolve(match)),
  };

  const txLike = { bracketGame: bracketGameApi, match: matchApi };

  return {
    match: matchApi,
    bracketGame: bracketGameApi,
    $transaction: jest.fn((cb: (tx: typeof txLike) => Promise<unknown>) =>
      cb(txLike),
    ),
    rows,
  };
}

describe('BracketService.submitResult — F3-6 정정 재계산', () => {
  const GATEWAY_STUB = { emitBracketUpdated: jest.fn() };

  afterEach(() => {
    GATEWAY_STUB.emitBracketUpdated.mockClear();
  });

  function buildScenario(matchStatus = 'LIVE') {
    // 원래 결과: G1 A승(3-2) · G2 B승(2-1) · G3 무승부(2-2) → 순위 A>B>C → G4(미진행) = A vs B
    return buildPrismaMock(
      [
        row(1, 'A', 'B', 3, 2, 'A'),
        row(2, 'B', 'C', 2, 1, 'B'),
        row(3, 'A', 'C', 2, 2, 'DRAW'),
        row(4, 'A', 'B'),
      ],
      matchStatus,
    );
  }

  it('아직 스코어가 없던 프런티어(G4)는 삭제 후 새 프로젝션으로 교체된다', async () => {
    const prisma = buildScenario();
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    // G1을 뒤집는다(A승 → B승, 1-3)
    await service.submitResult('t1', 'm1', 1, { homeScore: 1, awayScore: 3 });

    const g4 = prisma.rows.find((r) => r.gameNo === 4);
    expect(g4).toMatchObject({
      squadHome: 'B',
      squadAway: 'C',
      homeScore: null,
      awayScore: null,
      needsReview: false,
    });
    // 원래 G4 행(id: g4, A vs B)은 삭제되고 같은 gameNo에 새 행이 생성됐다
    expect(prisma.bracketGame.delete).toHaveBeenCalledWith({
      where: { id: 'g4' },
    });
    expect(prisma.bracketGame.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          gameNo: 4,
          squadHome: 'B',
          squadAway: 'C',
        }),
      }),
    );
  });

  it('이미 스코어가 있는 G2·G3는 조합이 어긋나도 삭제되지 않고 needsReview=true만 세팅된다', async () => {
    const prisma = buildScenario();
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    await service.submitResult('t1', 'm1', 1, { homeScore: 1, awayScore: 3 });

    const g2 = prisma.rows.find((r) => r.gameNo === 2);
    const g3 = prisma.rows.find((r) => r.gameNo === 3);

    // 스코어·조합은 그대로 보존되고 needsReview만 켜진다 — delete가 호출되지 않았다
    expect(g2).toMatchObject({
      squadHome: 'B',
      squadAway: 'C',
      homeScore: 2,
      awayScore: 1,
      needsReview: true,
    });
    expect(g3).toMatchObject({
      squadHome: 'A',
      squadAway: 'C',
      homeScore: 2,
      awayScore: 2,
      needsReview: true,
    });
    expect(prisma.bracketGame.delete).not.toHaveBeenCalledWith({
      where: { id: 'g2' },
    });
    expect(prisma.bracketGame.delete).not.toHaveBeenCalledWith({
      where: { id: 'g3' },
    });
  });

  it('정정 대상(G1) 자체는 스코어·승자가 갱신되고 needsReview는 세팅되지 않는다', async () => {
    const prisma = buildScenario();
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    await service.submitResult('t1', 'm1', 1, { homeScore: 1, awayScore: 3 });

    const g1 = prisma.rows.find((r) => r.gameNo === 1);
    expect(g1).toMatchObject({
      homeScore: 1,
      awayScore: 3,
      winnerSquad: 'B',
      needsReview: false,
    });
  });

  it('커밋 후 bracket:updated를 needsReview 플래그를 포함해 1회 emit한다', async () => {
    const prisma = buildScenario();
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    await service.submitResult('t1', 'm1', 1, { homeScore: 1, awayScore: 3 });

    expect(GATEWAY_STUB.emitBracketUpdated).toHaveBeenCalledTimes(1);
    const payload = firstEmittedPayload(GATEWAY_STUB.emitBracketUpdated);
    const g2Payload = payload.games.find((g) => g.gameNo === 2);
    expect(g2Payload).toMatchObject({ needsReview: true });
  });

  it('매치가 FINISHED면 프런티어(G4)를 삭제만 하고 새 경기를 생성하지 않는다', async () => {
    const prisma = buildScenario('FINISHED');
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    await service.submitResult('t1', 'm1', 1, { homeScore: 1, awayScore: 3 });

    expect(prisma.rows.find((r) => r.gameNo === 4)).toBeUndefined();
    expect(prisma.bracketGame.delete).toHaveBeenCalledWith({
      where: { id: 'g4' },
    });
    expect(prisma.bracketGame.create).not.toHaveBeenCalled();
  });

  it('매치가 CANCELED면 프런티어를 새로 생성하지 않는다', async () => {
    const prisma = buildScenario('CANCELED');
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    await service.submitResult('t1', 'm1', 1, { homeScore: 1, awayScore: 3 });

    expect(prisma.rows.find((r) => r.gameNo === 4)).toBeUndefined();
    expect(prisma.bracketGame.create).not.toHaveBeenCalled();
  });

  it('다른 팀 매치 id면 404 — 팀 격리', async () => {
    const prisma = buildScenario();
    prisma.match.findFirst.mockResolvedValueOnce(null as never);
    const service = new BracketService(prisma as never, GATEWAY_STUB as never);

    await expect(
      service.submitResult('other-team', 'm1', 1, {
        homeScore: 1,
        awayScore: 3,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
