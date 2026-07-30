/**
 * 지각 판정 경계값(F1-6)과 게스트 행 동기화(guestCount 증가/감소, GOING 해제 시 전량 삭제)를
 * Prisma 목으로 검증한다. 실제 시각 비교 규칙은 DB 없이도 100% 검증 가능하다.
 */
import type { ConfigService } from '@nestjs/config';
import { AttendanceService } from './attendance.service';

function buildPrismaMock() {
  const guests = new Map<
    string,
    {
      id: string;
      matchId: string;
      invitedById: string;
      name: string;
      rating: string;
      position: string;
    }
  >();
  const checks = new Map<
    string,
    {
      matchId: string;
      userId: string;
      checkedAt: Date;
      isLate: boolean;
      source: string;
      checkedById: string | null;
    }
  >();
  let guestSeq = 0;

  return {
    guests,
    checks,
    match: {
      findFirst: jest.fn(),
    },
    team: {
      findUniqueOrThrow: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    attendanceVote: {
      upsert: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    matchGuest: {
      findMany: jest.fn(
        async ({
          where,
        }: {
          where: { matchId: string; invitedById?: string };
        }) =>
          [...guests.values()].filter(
            (g) =>
              g.matchId === where.matchId &&
              (!where.invitedById || g.invitedById === where.invitedById),
          ),
      ),
      deleteMany: jest.fn(
        async ({
          where,
        }: {
          where: {
            matchId?: string;
            invitedById?: string;
            id?: { in: string[] };
          };
        }) => {
          let count = 0;
          for (const [id, g] of [...guests.entries()]) {
            const matches =
              (where.id ? where.id.in.includes(id) : true) &&
              (where.matchId ? g.matchId === where.matchId : true) &&
              (where.invitedById ? g.invitedById === where.invitedById : true);
            if (matches) {
              guests.delete(id);
              count++;
            }
          }
          return { count };
        },
      ),
      createMany: jest.fn(
        async ({
          data,
        }: {
          data: Array<{
            matchId: string;
            invitedById: string;
            name: string;
            rating: string;
            position: string;
          }>;
        }) => {
          for (const d of data) {
            const id = `guest-${++guestSeq}`;
            guests.set(id, { id, ...d });
          }
          return { count: data.length };
        },
      ),
      count: jest.fn().mockResolvedValue(0),
    },
    attendanceCheck: {
      findUnique: jest.fn(
        async ({
          where: { matchId_userId },
        }: {
          where: { matchId_userId: { matchId: string; userId: string } };
        }) => {
          return (
            checks.get(`${matchId_userId.matchId}:${matchId_userId.userId}`) ??
            null
          );
        },
      ),
      create: jest.fn(
        async ({
          data,
        }: {
          data: {
            matchId: string;
            userId: string;
            checkedAt: Date;
            isLate: boolean;
            source: string;
            checkedById: string | null;
          };
        }) => {
          checks.set(`${data.matchId}:${data.userId}`, data);
          return data;
        },
      ),
      deleteMany: jest.fn(
        async ({ where }: { where: { matchId: string; userId: string } }) => {
          const key = `${where.matchId}:${where.userId}`;
          const existed = checks.delete(key);
          return { count: existed ? 1 : 0 };
        },
      ),
      count: jest.fn().mockResolvedValue(0),
    },
    momVote: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(mockTx()),
    ),
  };

  function mockTx() {
    return {
      attendanceVote: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      matchGuest: {
        findMany: jest.fn(
          async ({
            where,
          }: {
            where: { matchId: string; invitedById: string };
          }) =>
            [...guests.values()].filter(
              (g) =>
                g.matchId === where.matchId &&
                g.invitedById === where.invitedById,
            ),
        ),
        deleteMany: jest.fn(
          async ({
            where,
          }: {
            where: {
              matchId?: string;
              invitedById?: string;
              id?: { in: string[] };
            };
          }) => {
            let count = 0;
            for (const [id, g] of [...guests.entries()]) {
              const matches =
                (where.id ? where.id.in.includes(id) : true) &&
                (where.matchId ? g.matchId === where.matchId : true) &&
                (where.invitedById
                  ? g.invitedById === where.invitedById
                  : true);
              if (matches) {
                guests.delete(id);
                count++;
              }
            }
            return { count };
          },
        ),
        createMany: jest.fn(
          async ({
            data,
          }: {
            data: Array<{
              matchId: string;
              invitedById: string;
              name: string;
              rating: string;
              position: string;
            }>;
          }) => {
            for (const d of data) {
              const id = `guest-${++guestSeq}`;
              guests.set(id, { id, ...d });
            }
            return { count: data.length };
          },
        ),
      },
    };
  }
}

const GATEWAY_STUB = {
  emitAttendanceUpdated: jest.fn(),
  emitCheckinUpdated: jest.fn(),
} as never;

const CONFIG_STUB = {
  getOrThrow: jest.fn().mockReturnValue('test-secret'),
} as unknown as ConfigService;

describe('AttendanceService — 지각 판정 경계값(F1-6)', () => {
  function build(lateGraceMinutes: number, kickoffAt: Date) {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'match-1',
      teamId: 'team-1',
      status: 'LIVE',
      kickoffAt,
    });
    prisma.team.findUniqueOrThrow.mockResolvedValue({ lateGraceMinutes });
    const service = new AttendanceService(
      prisma as never,
      GATEWAY_STUB,
      CONFIG_STUB,
    );
    return { service, prisma };
  }

  it('정확히 유예시간(5분) 경계에서는 지각이 아니다(초과분부터 지각)', async () => {
    const kickoffAt = new Date('2026-08-01T11:00:00.000Z');
    const { service } = build(5, kickoffAt);
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T11:05:00.000Z')); // 정확히 +5분

    const result = await service.checkin(
      'team-1',
      'match-1',
      { userId: 'u1', role: 'MEMBER' },
      { source: 'SELF' },
    );
    expect(result.isLate).toBe(false);
    jest.useRealTimers();
  });

  it('유예시간을 1초라도 넘기면 지각이다', async () => {
    const kickoffAt = new Date('2026-08-01T11:00:00.000Z');
    const { service } = build(5, kickoffAt);
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T11:05:01.000Z')); // +5분 1초

    const result = await service.checkin(
      'team-1',
      'match-1',
      { userId: 'u1', role: 'MEMBER' },
      { source: 'SELF' },
    );
    expect(result.isLate).toBe(true);
    jest.useRealTimers();
  });

  it('중복 체크인은 200 멱등 — 원래 판정값을 그대로 돌려준다', async () => {
    const kickoffAt = new Date('2026-08-01T11:00:00.000Z');
    const { service } = build(5, kickoffAt);
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T11:00:00.000Z'));
    const first = await service.checkin(
      'team-1',
      'match-1',
      { userId: 'u1', role: 'MEMBER' },
      { source: 'SELF' },
    );

    jest.setSystemTime(new Date('2026-08-01T12:00:00.000Z')); // 한참 뒤 재요청
    const second = await service.checkin(
      'team-1',
      'match-1',
      { userId: 'u1', role: 'MEMBER' },
      { source: 'SELF' },
    );

    expect(second.checkedAt).toBe(first.checkedAt);
    expect(second.isLate).toBe(first.isLate);
    jest.useRealTimers();
  });

  it('ADMIN 소스가 아닌데 대리 체크를 시도하면 403', async () => {
    const { service } = build(5, new Date());
    await expect(
      service.checkin(
        'team-1',
        'match-1',
        { userId: 'u1', role: 'MEMBER' },
        { source: 'ADMIN', userId: 'u2' },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('GEOFENCE 소스는 Phase 2 자리 — 400 NOT_IMPLEMENTED', async () => {
    const { service } = build(5, new Date());
    await expect(
      service.checkin(
        'team-1',
        'match-1',
        { userId: 'u1', role: 'MEMBER' },
        { source: 'GEOFENCE', lat: 37.5, lng: 127 },
      ),
    ).rejects.toMatchObject({ code: 'NOT_IMPLEMENTED' });
  });
});

describe('AttendanceService — 게스트 행 동기화(DATA-MODEL 3장)', () => {
  function build() {
    const prisma = buildPrismaMock();
    prisma.match.findFirst.mockResolvedValue({
      id: 'match-1',
      teamId: 'team-1',
      status: 'SCHEDULED',
    });
    const service = new AttendanceService(
      prisma as never,
      GATEWAY_STUB,
      CONFIG_STUB,
    );
    return { service, prisma };
  }

  it('GOING + guestCount 증가 → 부족분만큼 게스트 행이 생성된다', async () => {
    const { service, prisma } = build();
    await service.vote('team-1', 'match-1', 'u1', {
      status: 'GOING',
      guestCount: 2,
    });
    const mine = [...prisma.guests.values()].filter(
      (g) => g.invitedById === 'u1',
    );
    expect(mine).toHaveLength(2);
  });

  it('guestCount를 줄이면 초과분만 삭제된다', async () => {
    const { service, prisma } = build();
    await service.vote('team-1', 'match-1', 'u1', {
      status: 'GOING',
      guestCount: 3,
    });
    await service.vote('team-1', 'match-1', 'u1', {
      status: 'GOING',
      guestCount: 1,
    });
    const mine = [...prisma.guests.values()].filter(
      (g) => g.invitedById === 'u1',
    );
    expect(mine).toHaveLength(1);
  });

  it('status가 GOING이 아니게 되면 내 게스트는 전량 삭제된다', async () => {
    const { service, prisma } = build();
    await service.vote('team-1', 'match-1', 'u1', {
      status: 'GOING',
      guestCount: 2,
    });
    await service.vote('team-1', 'match-1', 'u1', {
      status: 'NOT_GOING',
      guestCount: 0,
    });
    const mine = [...prisma.guests.values()].filter(
      (g) => g.invitedById === 'u1',
    );
    expect(mine).toHaveLength(0);
  });
});
