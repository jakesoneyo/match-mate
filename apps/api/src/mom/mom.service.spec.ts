/**
 * MomService.vote — 자격 검사 3종(API.md 9장) + voterHash에 matchId가 섞이는지(F4-2/P-5).
 */
import { MomService } from './mom.service';

/** `jest.fn()`은 인자 타입이 `any`라 직접 인덱싱하면 unsafe-member-access에 걸린다 — 한 번에 캐스팅한다 */
function firstVoterHash(createMock: jest.Mock): string {
  const calls = createMock.mock.calls as [{ data: { voterHash: string } }][];
  return calls[0][0].data.voterHash;
}

const CONFIG_STUB = {
  getOrThrow: jest.fn().mockReturnValue('test-mom-secret-please-ignore'),
};
const GATEWAY_STUB = {
  emitMomProgress: jest.fn(),
  emitMomRevealed: jest.fn(),
};

function buildPrismaMock() {
  return {
    match: {
      findFirst: jest.fn(),
      // 기본값: 개봉 선점 실패(count:0) — tryReveal이 조용히 종료되어 개별 vote() 테스트가
      // 개봉 로직의 부수효과에 얽히지 않는다. 개봉 자체는 mom-reveal-race.int-spec에서 검증한다.
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    attendanceCheck: {
      findUnique: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    momVote: {
      create: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  };
}

describe('MomService.vote — 자격 검사 3종', () => {
  it('내 출석 체크가 없으면 422 NOT_ELIGIBLE', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      momStatus: 'OPEN',
    });
    prisma.attendanceCheck.findUnique.mockResolvedValue(null); // 내 체크도 없음

    const service = new MomService(
      prisma as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    await expect(
      service.vote('t1', 'm1', 'me', { targetId: 'target-1' }),
    ).rejects.toMatchObject({ code: 'NOT_ELIGIBLE' });
    expect(prisma.momVote.create).not.toHaveBeenCalled();
  });

  it('본인에게 투표하면 422 NOT_ELIGIBLE', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      momStatus: 'OPEN',
    });
    prisma.attendanceCheck.findUnique.mockResolvedValue({ id: 'chk1' }); // 내 체크 존재

    const service = new MomService(
      prisma as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    await expect(
      service.vote('t1', 'm1', 'me', { targetId: 'me' }),
    ).rejects.toMatchObject({ code: 'NOT_ELIGIBLE' });
    expect(prisma.momVote.create).not.toHaveBeenCalled();
  });

  it('대상이 출석 체크하지 않았으면 422 NOT_ELIGIBLE', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      momStatus: 'OPEN',
    });
    // 내 체크는 있지만 대상 체크는 없음 — 두 번째 findUnique 호출을 null로
    prisma.attendanceCheck.findUnique
      .mockResolvedValueOnce({ id: 'chk-me' })
      .mockResolvedValueOnce(null);

    const service = new MomService(
      prisma as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    await expect(
      service.vote('t1', 'm1', 'me', { targetId: 'target-1' }),
    ).rejects.toMatchObject({ code: 'NOT_ELIGIBLE' });
    expect(prisma.momVote.create).not.toHaveBeenCalled();
  });

  it('자격을 모두 충족하면 투표가 저장되고 mom:progress가 emit된다', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      momStatus: 'OPEN',
    });
    prisma.attendanceCheck.findUnique
      .mockResolvedValueOnce({ id: 'chk-me' })
      .mockResolvedValueOnce({ id: 'chk-target' });
    prisma.momVote.count.mockResolvedValue(3);
    prisma.attendanceCheck.count.mockResolvedValue(10); // 아직 전원 완료 아님 → tryReveal 안 탐

    const service = new MomService(
      prisma as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    const result = await service.vote('t1', 'm1', 'me', {
      targetId: 'target-1',
    });

    expect(result).toEqual({ votedCount: 3, eligibleCount: 10, iVoted: true });
    expect(prisma.momVote.create).toHaveBeenCalledWith({
      data: {
        matchId: 'm1',
        voterHash: expect.any(String),
        targetId: 'target-1',
      },
    });
    expect(GATEWAY_STUB.emitMomProgress).toHaveBeenCalledWith({
      matchId: 'm1',
      votedCount: 3,
      eligibleCount: 10,
    });
    expect(prisma.match.updateMany).not.toHaveBeenCalled(); // 전원 완료가 아니므로 개봉 시도 없음
  });

  it('MOM이 OPEN이 아니면 400 MOM_NOT_OPEN', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      momStatus: 'NOT_OPEN',
    });

    const service = new MomService(
      prisma as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    await expect(
      service.vote('t1', 'm1', 'me', { targetId: 'target-1' }),
    ).rejects.toMatchObject({ code: 'MOM_NOT_OPEN' });
  });

  it('다른 팀 매치 id면 404 — 팀 격리', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue(null);

    const service = new MomService(
      prisma as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    await expect(
      service.vote('t1', 'other-team-match', 'me', { targetId: 'target-1' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('MomService — voterHash에 matchId가 섞인다(P-5)', () => {
  it('같은 유저라도 매치가 다르면 해시가 달라진다', async () => {
    const prismaA = buildPrismaMock();
    prismaA.match.findFirst.mockResolvedValue({
      id: 'match-A',
      teamId: 't1',
      momStatus: 'OPEN',
    });
    prismaA.attendanceCheck.findUnique
      .mockResolvedValueOnce({ id: 'chk-me' })
      .mockResolvedValueOnce({ id: 'chk-target' });

    const prismaB = buildPrismaMock();
    prismaB.match.findFirst.mockResolvedValue({
      id: 'match-B',
      teamId: 't1',
      momStatus: 'OPEN',
    });
    prismaB.attendanceCheck.findUnique
      .mockResolvedValueOnce({ id: 'chk-me' })
      .mockResolvedValueOnce({ id: 'chk-target' });

    const serviceA = new MomService(
      prismaA as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );
    const serviceB = new MomService(
      prismaB as never,
      CONFIG_STUB as never,
      GATEWAY_STUB as never,
    );

    await serviceA.vote('t1', 'match-A', 'same-user', { targetId: 'target-1' });
    await serviceB.vote('t1', 'match-B', 'same-user', { targetId: 'target-1' });

    const hashA = firstVoterHash(prismaA.momVote.create);
    const hashB = firstVoterHash(prismaB.momVote.create);

    expect(hashA).not.toBe(hashB);
  });
});
