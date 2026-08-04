/**
 * SC-14 — refresh 토큰 회전 + 재사용 탐지. Prisma는 인메모리 목으로 대체해
 * DB 없이 상태 전이 로직만 검증한다.
 */
import { ConfigService } from '@nestjs/config';
import { RefreshTokenService } from './refresh-token.service';

interface FakeRow {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  replacedById: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  clientType: string;
}

function createFakePrisma() {
  const rows = new Map<string, FakeRow>();
  let seq = 0;

  return {
    rows,
    refreshToken: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Omit<FakeRow, 'id' | 'replacedById' | 'revokedAt'>;
        }) => {
          const row: FakeRow = {
            id: `row-${++seq}`,
            replacedById: null,
            revokedAt: null,
            ...data,
          };
          rows.set(row.id, row);
          return row;
        },
      ),
      findUnique: jest.fn(
        async ({ where: { tokenHash } }: { where: { tokenHash: string } }) => {
          return (
            [...rows.values()].find((r) => r.tokenHash === tokenHash) ?? null
          );
        },
      ),
      update: jest.fn(
        async ({
          where: { id },
          data,
        }: {
          where: { id: string };
          data: Partial<FakeRow>;
        }) => {
          const row = rows.get(id);
          if (!row) throw new Error('not found');
          Object.assign(row, data);
          return row;
        },
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { familyId: string; revokedAt: null };
          data: Partial<FakeRow>;
        }) => {
          let count = 0;
          for (const row of rows.values()) {
            if (row.familyId === where.familyId && row.revokedAt === null) {
              Object.assign(row, data);
              count++;
            }
          }
          return { count };
        },
      ),
    },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(mockPrismaTx(rows)),
    ),
  };
}

// $transaction 콜백에 넘기는 tx 객체도 같은 인메모리 저장소를 공유해야 한다
function mockPrismaTx(rows: Map<string, FakeRow>) {
  let seq = rows.size;
  return {
    refreshToken: {
      create: async ({
        data,
      }: {
        data: Omit<FakeRow, 'id' | 'replacedById' | 'revokedAt'>;
      }) => {
        const row: FakeRow = {
          id: `row-${++seq}-tx`,
          replacedById: null,
          revokedAt: null,
          ...data,
        };
        rows.set(row.id, row);
        return row;
      },
      update: async ({
        where: { id },
        data,
      }: {
        where: { id: string };
        data: Partial<FakeRow>;
      }) => {
        const row = rows.get(id);
        if (!row) throw new Error('not found');
        Object.assign(row, data);
        return row;
      },
    },
  };
}

describe('RefreshTokenService', () => {
  function build() {
    const prisma = createFakePrisma();
    const config = {
      get: jest.fn().mockReturnValue(14),
    } as unknown as ConfigService;
    const service = new RefreshTokenService(prisma as never, config);
    return { service, prisma };
  }

  it('issueFamily는 새 토큰 행을 하나 만든다', async () => {
    const { service, prisma } = build();
    const issued = await service.issueFamily('user-1');
    expect(issued.raw).toBeTruthy();
    expect(prisma.rows.size).toBe(1);
  });

  it('issueFamily는 clientType을 기본값 web으로 기록하고, 넘기면 mobile로도 기록한다', async () => {
    const { service, prisma } = build();
    await service.issueFamily('user-1');
    await service.issueFamily('user-1', 'mobile');

    const clientTypes = [...prisma.rows.values()].map((r) => r.clientType);
    expect(clientTypes).toEqual(['web', 'mobile']);
  });

  it('rotate는 기존 토큰을 revoke하고 같은 familyId로 새 토큰을 발급한다', async () => {
    const { service } = build();
    const issued = await service.issueFamily('user-1');

    const rotated = await service.rotate(issued.raw);
    expect(rotated.familyId).toBe(issued.familyId);
    expect(rotated.raw).not.toBe(issued.raw);
  });

  it('회전된(=revoke된) 토큰을 다시 제시하면 재사용 탐지 → 패밀리 전체가 폐기되고 401을 던진다(SC-14)', async () => {
    const { service, prisma } = build();
    const issued = await service.issueFamily('user-1');
    await service.rotate(issued.raw); // 정상 회전 — issued.raw는 이제 revoked

    await expect(service.rotate(issued.raw)).rejects.toMatchObject({
      code: 'TOKEN_REUSE_DETECTED',
    });

    // 패밀리 전체가 폐기됐는지 — 같은 familyId의 모든 행이 revoked여야 한다
    const allRevoked = [...prisma.rows.values()]
      .filter((r) => r.familyId === issued.familyId)
      .every((r) => r.revokedAt !== null);
    expect(allRevoked).toBe(true);
  });

  it('만료된 토큰은 재사용 탐지가 아니라 그냥 401(UNAUTHORIZED)', async () => {
    const { service, prisma } = build();
    const issued = await service.issueFamily('user-1');
    const row = [...prisma.rows.values()][0];
    row.expiresAt = new Date(Date.now() - 1000);

    await expect(service.rotate(issued.raw)).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('모르는 토큰은 401', async () => {
    const { service } = build();
    await expect(service.rotate('never-issued')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('revokeByPresentedToken은 토큰이 없어도 멱등하게 통과한다(로그아웃)', async () => {
    const { service } = build();
    await expect(
      service.revokeByPresentedToken(undefined),
    ).resolves.toBeUndefined();
  });
});
