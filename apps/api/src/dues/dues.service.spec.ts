/**
 * 회비 토글(F8-5)의 amount 기본값 채우기 · 재호출 시 기존 값 유지 · 삭제 멱등성 ·
 * 팀 격리(다른 팀 userId → 404) · yearMonth 형식 검증을 목(mock) Prisma로 검증한다.
 */
import { DuesService } from './dues.service';

function buildPrismaMock() {
  return {
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    team: {
      findUniqueOrThrow: jest.fn(),
    },
    duesPayment: {
      deleteMany: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
}

describe('DuesService.togglePayment', () => {
  it('yearMonth 형식이 아니면 400 INVALID_YEAR_MONTH', async () => {
    const prisma = buildPrismaMock();
    const service = new DuesService(prisma as never);

    await expect(
      service.togglePayment('team-1', 'u1', '2026/01', { paid: true }),
    ).rejects.toMatchObject({ code: 'INVALID_YEAR_MONTH' });
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('다른 팀의 userId면 404 — 팀 격리(findFirst + teamId)', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue(null);
    const service = new DuesService(prisma as never);

    await expect(
      service.togglePayment('team-1', 'other-team-user', '2026-01', {
        paid: true,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-team-user', teamId: 'team-1' },
      select: { id: true, duesOverrideAmount: true },
    });
  });

  it('paid:false는 행을 삭제한다(없어도 200, 멱등)', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      duesOverrideAmount: null,
    });
    prisma.duesPayment.deleteMany.mockResolvedValue({ count: 0 });
    const service = new DuesService(prisma as never);

    const result = await service.togglePayment('team-1', 'u1', '2026-01', {
      paid: false,
    });
    expect(result).toEqual({ userId: 'u1', yearMonth: '2026-01', paid: false });
    expect(prisma.duesPayment.deleteMany).toHaveBeenCalledWith({
      where: { teamId: 'team-1', userId: 'u1', yearMonth: '2026-01' },
    });
  });

  it('개인 예외액이 있으면 amount 생략 시 그 값을 쓴다(팀 기본액 조회 안 함)', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      duesOverrideAmount: 15000,
    });
    prisma.duesPayment.upsert.mockResolvedValue({
      userId: 'u1',
      yearMonth: '2026-01',
      amount: 15000,
      paidAt: new Date('2026-01-05T00:00:00Z'),
    });
    const service = new DuesService(prisma as never);

    const result = await service.togglePayment('team-1', 'u1', '2026-01', {
      paid: true,
    });
    expect(result).toMatchObject({ paid: true, amount: 15000 });
    expect(prisma.team.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(prisma.duesPayment.upsert).toHaveBeenCalledWith({
      where: {
        teamId_userId_yearMonth: {
          teamId: 'team-1',
          userId: 'u1',
          yearMonth: '2026-01',
        },
      },
      create: {
        teamId: 'team-1',
        userId: 'u1',
        yearMonth: '2026-01',
        amount: 15000,
      },
      update: {},
    });
  });

  it('개인 예외액이 없으면 amount 생략 시 팀 기본액으로 채운다', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      duesOverrideAmount: null,
    });
    prisma.team.findUniqueOrThrow.mockResolvedValue({
      monthlyDuesAmount: 30000,
    });
    prisma.duesPayment.upsert.mockResolvedValue({
      userId: 'u1',
      yearMonth: '2026-01',
      amount: 30000,
      paidAt: new Date('2026-01-05T00:00:00Z'),
    });
    const service = new DuesService(prisma as never);

    const result = await service.togglePayment('team-1', 'u1', '2026-01', {
      paid: true,
    });
    expect(result).toMatchObject({ paid: true, amount: 30000 });
    expect(prisma.duesPayment.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ amount: 30000 }),
      }),
    );
  });

  it('amount를 명시하면 우선 사용하고, update 절에도 그대로 반영한다', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      duesOverrideAmount: 15000,
    });
    prisma.duesPayment.upsert.mockResolvedValue({
      userId: 'u1',
      yearMonth: '2026-01',
      amount: 20000,
      paidAt: new Date('2026-01-05T00:00:00Z'),
    });
    const service = new DuesService(prisma as never);

    await service.togglePayment('team-1', 'u1', '2026-01', {
      paid: true,
      amount: 20000,
    });
    expect(prisma.duesPayment.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ amount: 20000 }),
        update: { amount: 20000 },
      }),
    );
  });

  it('amount 없이 재호출하면 update 절이 빈 객체 — 기존 값을 덮어쓰지 않는다', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      duesOverrideAmount: null,
    });
    prisma.team.findUniqueOrThrow.mockResolvedValue({
      monthlyDuesAmount: 30000,
    });
    prisma.duesPayment.upsert.mockResolvedValue({
      userId: 'u1',
      yearMonth: '2026-01',
      amount: 15000, // DB에 이미 저장된 값(예외적으로 이전에 다른 금액으로 저장됨)
      paidAt: new Date('2026-01-05T00:00:00Z'),
    });
    const service = new DuesService(prisma as never);

    const result = await service.togglePayment('team-1', 'u1', '2026-01', {
      paid: true,
    });
    expect(prisma.duesPayment.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: {} }),
    );
    // 업서트 결과(DB의 실제 값)를 그대로 반환 — 서비스가 임의로 값을 덮어쓰지 않는다
    expect(result).toMatchObject({ amount: 15000 });
  });
});

describe('DuesService.getGrid', () => {
  it('12개월 전체 키를 채우고, 납부 없는 달은 null, totalPaid는 합산된다', async () => {
    const prisma = buildPrismaMock();
    prisma.team.findUniqueOrThrow.mockResolvedValue({
      monthlyDuesAmount: 30000,
    });
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', name: '손영부', duesOverrideAmount: 15000 },
    ]);
    prisma.duesPayment.findMany.mockResolvedValue([
      {
        userId: 'u1',
        yearMonth: '2026-01',
        amount: 15000,
        paidAt: new Date('2026-01-05T00:00:00Z'),
      },
      {
        userId: 'u1',
        yearMonth: '2026-02',
        amount: 15000,
        paidAt: new Date('2026-02-05T00:00:00Z'),
      },
    ]);
    const service = new DuesService(prisma as never);

    const result = await service.getGrid('team-1', 2026);
    expect(result.year).toBe(2026);
    expect(result.monthlyAmount).toBe(30000);
    expect(Object.keys(result.members[0].payments)).toHaveLength(12);
    expect(result.members[0].payments['2026-01']).toMatchObject({
      amount: 15000,
    });
    expect(result.members[0].payments['2026-03']).toBeNull();
    expect(result.members[0].overrideAmount).toBe(15000);
    expect(result.members[0].totalPaid).toBe(30000);
  });

  it('year 생략 시 현재 UTC 연도를 쓴다', async () => {
    const prisma = buildPrismaMock();
    prisma.team.findUniqueOrThrow.mockResolvedValue({
      monthlyDuesAmount: 30000,
    });
    const service = new DuesService(prisma as never);

    const result = await service.getGrid('team-1');
    expect(result.year).toBe(new Date().getUTCFullYear());
  });
});
