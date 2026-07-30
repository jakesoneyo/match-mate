/**
 * 상태 전이 규칙(API.md 5장) · FINISHED 전이 시 momStatus=OPEN + mom:progress emit ·
 * 정기 매치 스케줄러 멱등성(SC-20, `skipDuplicates`가 호출되는지).
 */
import { MatchesService } from './matches.service';

function buildPrismaMock() {
  return {
    match: {
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    attendanceCheck: { count: jest.fn().mockResolvedValue(0) },
    attendanceVote: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    matchGuest: { groupBy: jest.fn().mockResolvedValue([]) },
    user: { count: jest.fn().mockResolvedValue(0) },
    team: { findMany: jest.fn().mockResolvedValue([]) },
  };
}

const GATEWAY_STUB = { emitMomProgress: jest.fn() };

describe('MatchesService.changeStatus', () => {
  it('SCHEDULED → LIVE는 허용된다', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      status: 'SCHEDULED',
    });
    prisma.match.update.mockResolvedValue({ id: 'm1', status: 'LIVE' });

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    await expect(
      service.changeStatus('t1', 'm1', { status: 'LIVE' }),
    ).resolves.toMatchObject({ status: 'LIVE' });
  });

  it('SCHEDULED → FINISHED는 허용되지 않는다(400 INVALID_STATE)', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      status: 'SCHEDULED',
    });

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    await expect(
      service.changeStatus('t1', 'm1', { status: 'FINISHED' }),
    ).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });
  });

  it('LIVE → FINISHED 전이 시 momStatus=OPEN·endedAt이 함께 설정되고 mom:progress가 emit된다', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'm1',
      teamId: 't1',
      status: 'LIVE',
    });
    prisma.match.update.mockResolvedValue({
      id: 'm1',
      status: 'FINISHED',
      momStatus: 'OPEN',
    });
    prisma.attendanceCheck.count.mockResolvedValue(12);

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    await service.changeStatus('t1', 'm1', { status: 'FINISHED' });

    expect(prisma.match.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'FINISHED',
          momStatus: 'OPEN',
        }),
      }),
    );
    expect(GATEWAY_STUB.emitMomProgress).toHaveBeenCalledWith({
      matchId: 'm1',
      votedCount: 0,
      eligibleCount: 12,
    });
  });

  it('다른 팀 매치 id면 404 — 팀 격리', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue(null);

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    await expect(
      service.changeStatus('t1', 'other-team-match', { status: 'LIVE' }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('MatchesService.ensureRegularMatches — SC-20 멱등성', () => {
  it('정기 일정이 없는 팀은 건드리지 않는다', async () => {
    const prisma = buildPrismaMock();
    prisma.team.findMany.mockResolvedValue([]);

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    const result = await service.ensureRegularMatches();

    expect(result.created).toBe(0);
    expect(prisma.match.createMany).not.toHaveBeenCalled();
  });

  it('createMany를 skipDuplicates:true로 호출한다 — DB UNIQUE(teamId, kickoffAt)가 최종 방어선', async () => {
    const prisma = buildPrismaMock();
    prisma.team.findMany.mockResolvedValue([
      {
        id: 'team-1',
        timezone: 'Asia/Seoul',
        regularWeekday: new Date().getDay(), // 오늘이 정기 요일이라 최소 1건은 후보에 걸린다
        regularTime: '20:00',
        regularVenueName: '구장',
        regularVenueAddr: '주소',
      },
    ]);
    prisma.match.createMany.mockResolvedValue({ count: 2 });

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    await service.ensureRegularMatches();

    expect(prisma.match.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
  });

  it('두 번 연달아 실행해도(멱등) 매번 skipDuplicates로 요청한다 — 실제 중복 방지는 DB UNIQUE 제약이 담당', async () => {
    const prisma = buildPrismaMock();
    prisma.team.findMany.mockResolvedValue([
      {
        id: 'team-1',
        timezone: 'Asia/Seoul',
        regularWeekday: new Date().getDay(),
        regularTime: '20:00',
        regularVenueName: null,
        regularVenueAddr: null,
      },
    ]);
    // 두 번째 호출은 skipDuplicates 덕분에 신규 생성이 0건이어야 정상(실제 DB에서 검증되는 부분)
    prisma.match.createMany
      .mockResolvedValueOnce({ count: 2 })
      .mockResolvedValueOnce({ count: 0 });

    const service = new MatchesService(prisma as never, GATEWAY_STUB as never);
    const first = await service.ensureRegularMatches();
    const second = await service.ensureRegularMatches();

    expect(first.created).toBe(2);
    expect(second.created).toBe(0);
    expect(prisma.match.createMany).toHaveBeenCalledTimes(2);
  });
});
