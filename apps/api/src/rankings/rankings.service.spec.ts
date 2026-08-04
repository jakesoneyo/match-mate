/**
 * 출석 현황 그리드(F8-e) 집계 로직 — 연도 필터링·체크인 집계가 멤버별로 정확히 갈리는지
 * 목(mock) Prisma로 검증한다(실제 팀 격리는 team-isolation 통합 테스트가 담당).
 */
import { RankingsService } from './rankings.service';

function buildPrismaMock() {
  return {
    match: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    attendanceCheck: { findMany: jest.fn().mockResolvedValue([]) },
  };
}

const STATS_STUB = {} as never;

describe('RankingsService.attendanceGrid', () => {
  it('연도 내 매치만 골라 멤버별 체크인 집계를 만든다', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findMany.mockResolvedValue([
      { id: 'm1', kickoffAt: new Date('2026-01-07T11:00:00Z') },
      { id: 'm2', kickoffAt: new Date('2026-01-14T11:00:00Z') },
    ]);
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', name: '손영부' },
      { id: 'u2', name: '데모01' },
    ]);
    prisma.attendanceCheck.findMany.mockResolvedValue([
      { matchId: 'm1', userId: 'u1' },
      { matchId: 'm2', userId: 'u1' },
      { matchId: 'm1', userId: 'u2' },
    ]);

    const service = new RankingsService(prisma as never, STATS_STUB);
    const result = await service.attendanceGrid('team-1', 2026);

    expect(result.matches).toHaveLength(2);
    const u1 = result.members.find((m) => m.user.id === 'u1');
    const u2 = result.members.find((m) => m.user.id === 'u2');
    expect(u1?.total).toBe(2);
    expect(u1?.checkedMatchIds.sort()).toEqual(['m1', 'm2']);
    expect(u2?.total).toBe(1);
    expect(u2?.checkedMatchIds).toEqual(['m1']);

    // 팀 스코프 + 연도 범위 필터가 실제로 걸리는지(NFR-P)
    expect(prisma.match.findMany).toHaveBeenCalledWith({
      where: {
        teamId: 'team-1',
        kickoffAt: {
          gte: new Date(Date.UTC(2026, 0, 1)),
          lt: new Date(Date.UTC(2027, 0, 1)),
        },
      },
      select: { id: true, kickoffAt: true },
      orderBy: { kickoffAt: 'asc' },
    });
  });

  it('체크인이 없는 멤버는 total 0, checkedMatchIds 빈 배열', async () => {
    const prisma = buildPrismaMock();
    prisma.match.findMany.mockResolvedValue([
      { id: 'm1', kickoffAt: new Date('2026-01-07T11:00:00Z') },
    ]);
    prisma.user.findMany.mockResolvedValue([{ id: 'u3', name: '결석자' }]);
    prisma.attendanceCheck.findMany.mockResolvedValue([]);

    const service = new RankingsService(prisma as never, STATS_STUB);
    const result = await service.attendanceGrid('team-1', 2026);

    expect(result.members[0]).toMatchObject({
      user: { id: 'u3', name: '결석자' },
      checkedMatchIds: [],
      total: 0,
    });
  });

  it('year 생략 시 현재 UTC 연도를 쓴다', async () => {
    const prisma = buildPrismaMock();
    const service = new RankingsService(prisma as never, STATS_STUB);
    await service.attendanceGrid('team-1');

    const call = prisma.match.findMany.mock.calls[0][0] as {
      where: { kickoffAt: { gte: Date } };
    };
    expect(call.where.kickoffAt.gte.getUTCFullYear()).toBe(
      new Date().getUTCFullYear(),
    );
  });
});
