/**
 * AuthService.oauthLogin — F6 콜백의 3가지 분기(기존 연동 로그인 · 신규 초대코드 합류 ·
 * 신규 새팀 생성) + F6-5 이메일 충돌 409. Prisma는 인메모리 목으로 대체한다
 * (teams.service.spec.ts·refresh-token.service.spec.ts와 같은 패턴).
 */
import type { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import type { RefreshTokenService } from './refresh-token.service';

interface FakePrisma {
  oAuthAccount: { findUnique: jest.Mock; create: jest.Mock };
  user: { findUnique: jest.Mock; create: jest.Mock };
  team: {
    findUnique: jest.Mock;
    findUniqueOrThrow: jest.Mock;
    create: jest.Mock;
  };
  $transaction: jest.Mock;
}

function buildPrismaMock(): FakePrisma {
  const prisma = {
    oAuthAccount: { findUnique: jest.fn(), create: jest.fn() },
    user: { findUnique: jest.fn(), create: jest.fn() },
    team: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
    },
  } as unknown as FakePrisma;
  // 트랜잭션 콜백에도 같은 목을 tx로 넘긴다 — 분기 로직만 검증하므로 진짜 격리는 필요 없다
  prisma.$transaction = jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
    fn(prisma),
  );
  return prisma;
}

const JWT_STUB = { sign: jest.fn().mockReturnValue('signed.jwt.token') };
const REFRESH_TOKENS_STUB = {
  issueFamily: jest.fn().mockResolvedValue({
    raw: 'raw-token',
    familyId: 'family-1',
    expiresAt: new Date(),
  }),
};

function build(prisma: FakePrisma) {
  return new AuthService(
    prisma as never,
    JWT_STUB as unknown as JwtService,
    REFRESH_TOKENS_STUB as unknown as RefreshTokenService,
  );
}

const GOOGLE_PROFILE = {
  provider: 'GOOGLE' as const,
  providerAccountId: 'google-uid-1',
  email: 'oauth-user@example.com',
  name: '구글유저',
};

describe('AuthService.oauthLogin — F6 콜백 3분기', () => {
  it('1) 이미 연동된 OAuthAccount가 있으면 state를 무시하고 로그인 처리한다', async () => {
    const prisma = buildPrismaMock();
    prisma.oAuthAccount.findUnique.mockResolvedValue({
      id: 'link-1',
      user: {
        id: 'user-1',
        teamId: 'team-1',
        role: 'MEMBER',
        email: GOOGLE_PROFILE.email,
        name: GOOGLE_PROFILE.name,
        rating: 'B',
        position: 'ALA',
      },
    });
    prisma.team.findUniqueOrThrow.mockResolvedValue({
      id: 'team-1',
      name: '팀',
      isDemo: false,
    });

    const service = build(prisma);
    const { payload } = await service.oauthLogin(GOOGLE_PROFILE, {
      purpose: 'oauth_state',
      intent: 'join',
      inviteCode: 'IGNOREME',
    });

    expect(payload.user.id).toBe('user-1');
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.oAuthAccount.create).not.toHaveBeenCalled();
  });

  it('2) 신규 + intent=join → 초대코드 합류 분기를 타고 OAuthAccount를 만든다', async () => {
    const prisma = buildPrismaMock();
    prisma.oAuthAccount.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null); // 이메일 충돌 없음
    prisma.team.findUnique.mockResolvedValue({
      id: 'team-2',
      name: '초대받은팀',
      isDemo: false,
    });
    prisma.user.create.mockResolvedValue({
      id: 'user-2',
      teamId: 'team-2',
      role: 'MEMBER',
      email: GOOGLE_PROFILE.email,
      name: GOOGLE_PROFILE.name,
      rating: 'B',
      position: 'ALA',
    });

    const service = build(prisma);
    const { payload } = await service.oauthLogin(GOOGLE_PROFILE, {
      purpose: 'oauth_state',
      intent: 'join',
      inviteCode: 'ABCD1234',
    });

    expect(payload.team.id).toBe('team-2');
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          teamId: 'team-2',
          passwordHash: null,
          role: 'MEMBER',
        }),
      }),
    );
    expect(prisma.oAuthAccount.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-2',
        provider: 'GOOGLE',
        providerAccountId: 'google-uid-1',
      },
    });
  });

  it('3) 신규 + intent=create → 새 팀 생성 분기를 타고 ADMIN으로 앉힌다', async () => {
    const prisma = buildPrismaMock();
    prisma.oAuthAccount.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.team.create.mockResolvedValue({
      id: 'team-3',
      name: '새팀',
      isDemo: false,
    });
    prisma.user.create.mockResolvedValue({
      id: 'user-3',
      teamId: 'team-3',
      role: 'ADMIN',
      email: GOOGLE_PROFILE.email,
      name: GOOGLE_PROFILE.name,
      rating: 'B',
      position: 'ALA',
    });

    const service = build(prisma);
    const { payload } = await service.oauthLogin(GOOGLE_PROFILE, {
      purpose: 'oauth_state',
      intent: 'create',
      teamName: '새팀',
    });

    expect(payload.user.role).toBe('ADMIN');
    expect(prisma.team.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: '새팀' }),
      }),
    );
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ passwordHash: null, role: 'ADMIN' }),
      }),
    );
  });

  it('F6-5: 이메일이 이미 비밀번호 계정으로 존재하면 409 EMAIL_LINKED_TO_PASSWORD_ACCOUNT', async () => {
    const prisma = buildPrismaMock();
    prisma.oAuthAccount.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({
      id: 'existing-user',
      email: GOOGLE_PROFILE.email,
      passwordHash: '$2b$10$hashedvalue',
    });

    const service = build(prisma);
    await expect(
      service.oauthLogin(GOOGLE_PROFILE, {
        purpose: 'oauth_state',
        intent: 'create',
        teamName: '새팀',
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_LINKED_TO_PASSWORD_ACCOUNT' });

    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.team.create).not.toHaveBeenCalled();
  });

  it('intent=login인데 연동 이력이 없으면 404 OAUTH_ACCOUNT_NOT_FOUND', async () => {
    const prisma = buildPrismaMock();
    prisma.oAuthAccount.findUnique.mockResolvedValue(null);

    const service = build(prisma);
    await expect(
      service.oauthLogin(GOOGLE_PROFILE, {
        purpose: 'oauth_state',
        intent: 'login',
      }),
    ).rejects.toMatchObject({ code: 'OAUTH_ACCOUNT_NOT_FOUND' });
  });
});

describe('AuthService.login — F6-6 소셜 전용 계정(passwordHash: null)은 명시적으로 거부', () => {
  it('비밀번호가 없는 계정은 401 INVALID_CREDENTIALS(비교 시도조차 하지 않는다)', async () => {
    const prisma = buildPrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      id: 'oauth-only-user',
      email: 'oauth-user@example.com',
      passwordHash: null,
      teamId: 'team-1',
    });

    const service = build(prisma);
    await expect(
      service.login({ email: 'oauth-user@example.com', password: 'whatever1' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
