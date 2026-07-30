/**
 * 마지막 ADMIN 자기 강등 차단(API.md 4장) · 팀 격리(다른 팀 userId → 404).
 */
import { TeamsService } from './teams.service';

function buildPrismaMock() {
  return {
    user: {
      findFirst: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    momAward: {
      groupBy: jest.fn().mockResolvedValue([]),
    },
  };
}

const STATS_STUB = {
  loadStats: jest.fn().mockResolvedValue(new Map()),
} as never;

describe('TeamsService.updateMember', () => {
  it('마지막 ADMIN이 스스로 MEMBER로 내리려 하면 422 LAST_ADMIN', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      teamId: 'team-1',
      role: 'ADMIN',
    });
    prisma.user.count.mockResolvedValue(1); // 팀에 ADMIN이 나 하나뿐

    const service = new TeamsService(prisma as never, STATS_STUB);
    await expect(
      service.updateMember(
        'team-1',
        'u1',
        { userId: 'u1' },
        { role: 'MEMBER' },
      ),
    ).rejects.toMatchObject({ code: 'LAST_ADMIN' });
  });

  it('ADMIN이 2명 이상이면 스스로 내리는 것도 허용된다', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      teamId: 'team-1',
      role: 'ADMIN',
    });
    prisma.user.count.mockResolvedValue(2);
    prisma.user.update.mockResolvedValue({
      id: 'u1',
      name: 'n',
      role: 'MEMBER',
      rating: 'B',
      position: 'ALA',
    });

    const service = new TeamsService(prisma as never, STATS_STUB);
    await expect(
      service.updateMember(
        'team-1',
        'u1',
        { userId: 'u1' },
        { role: 'MEMBER' },
      ),
    ).resolves.toMatchObject({ role: 'MEMBER' });
  });

  it('다른 팀의 userId면 404 — 팀 격리(findFirst + teamId)', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue(null); // teamId 불일치로 findFirst가 못 찾음

    const service = new TeamsService(prisma as never, STATS_STUB);
    await expect(
      service.updateMember(
        'team-1',
        'other-team-user',
        { userId: 'admin-1' },
        { rating: 'S' },
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // 팀 격리 규약: findFirst 호출에 teamId가 물려 있어야 한다
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-team-user', teamId: 'team-1' },
    });
  });
});
