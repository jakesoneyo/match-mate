/**
 * 회원가입(초대코드 합류 | 새 팀 생성) · 로그인 · refresh · logout · me · 소셜 로그인(F6).
 * 비밀번호는 데모 계정을 포함해 예외 없이 bcrypt 정상 경로를 탄다(CLAUDE.md 규약).
 */
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { endOfMonth, startOfMonth } from 'date-fns';
import type { LoginInput, RegisterInput } from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client.js';
import { generateInviteCode } from './invite-code.util';
import type { JwtPayload } from './jwt-payload.interface';
import type { NormalizedOAuthProfile } from './oauth/oauth-profile.interface';
import type { OAuthStatePayload } from './oauth/oauth-state.service';
import {
  RefreshTokenService,
  type IssuedRefreshToken,
} from './refresh-token.service';

const BCRYPT_COST = 10;

/** register()·oauthLogin() 양쪽이 채워 넣는 신규 유저의 공통 필드 */
interface NewUserData {
  email: string;
  passwordHash: string | null;
  name: string;
}

const DEFAULT_JERSEYS = [
  { squad: 'A' as const, label: '주황', colorHex: '#F97316' },
  { squad: 'B' as const, label: '검정', colorHex: '#111827' },
  { squad: 'C' as const, label: '형광', colorHex: '#A3E635' },
];

export interface UserBrief {
  id: string;
  email: string;
  name: string;
  role: string;
  rating: string;
  position: string;
}

export interface TeamBrief {
  id: string;
  name: string;
  isDemo: boolean;
}

export interface AuthPayload {
  accessToken: string;
  user: UserBrief;
  team: TeamBrief;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  private toUserBrief(user: {
    id: string;
    email: string;
    name: string;
    role: string;
    rating: string;
    position: string;
  }): UserBrief {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      rating: user.rating,
      position: user.position,
    };
  }

  private toTeamBrief(team: {
    id: string;
    name: string;
    isDemo: boolean;
  }): TeamBrief {
    return { id: team.id, name: team.name, isDemo: team.isDemo };
  }

  private signAccessToken(payload: JwtPayload): string {
    return this.jwt.sign(payload);
  }

  private async buildAuthPayload(
    user: { id: string; teamId: string; role: string } & Record<
      string,
      unknown
    >,
    team: { id: string; name: string; isDemo: boolean },
    clientType: 'web' | 'mobile' = 'web',
  ): Promise<{ payload: AuthPayload; issued: IssuedRefreshToken }> {
    const accessToken = this.signAccessToken({
      sub: user.id,
      teamId: user.teamId,
      role: user.role as JwtPayload['role'],
    });
    const issued = await this.refreshTokens.issueFamily(user.id, clientType);

    const payload: AuthPayload = {
      accessToken,
      user: this.toUserBrief(user as unknown as UserBrief),
      team: this.toTeamBrief(team),
    };
    return { payload, issued };
  }

  /**
   * 초대코드로 기존 팀에 합류시킨다. register()의 이메일/비밀번호 경로와 F6 OAuth 경로가
   * 함께 호출하는 공유 로직 — 트랜잭션 클라이언트(tx)를 받아 호출부가 커밋 시점을 정한다.
   *
   * @throws AppException 404 — 코드 존재 여부를 유추당하지 않도록 메시지를 단일화한다(API.md 3장)
   */
  private async joinTeamByInviteCode(
    tx: Prisma.TransactionClient,
    inviteCode: string,
    userData: NewUserData,
  ): Promise<{
    user: Awaited<ReturnType<Prisma.TransactionClient['user']['create']>>;
    team: Awaited<
      ReturnType<Prisma.TransactionClient['team']['findUniqueOrThrow']>
    >;
  }> {
    const existingTeam = await tx.team.findUnique({
      where: { inviteCode },
    });
    if (!existingTeam) {
      throw new AppException(
        404,
        'INVALID_INVITE_CODE',
        '유효하지 않은 초대코드입니다.',
      );
    }
    const createdUser = await tx.user.create({
      data: { teamId: existingTeam.id, ...userData, role: 'MEMBER' },
    });
    return { user: createdUser, team: existingTeam };
  }

  /**
   * 새 팀을 만들고 생성자를 ADMIN으로 앉힌다(초대코드·조끼 색 기본 3세트 동시 생성, B-3).
   * register()·F6 OAuth 경로 공유 로직 — joinTeamByInviteCode와 대칭인 다른 한 분기.
   */
  private async createNewTeam(
    tx: Prisma.TransactionClient,
    teamName: string,
    userData: NewUserData,
  ) {
    const createdTeam = await tx.team.create({
      data: {
        name: teamName,
        inviteCode: generateInviteCode(),
        jerseys: { createMany: { data: DEFAULT_JERSEYS } },
      },
    });
    const createdUser = await tx.user.create({
      data: { teamId: createdTeam.id, ...userData, role: 'ADMIN' },
    });
    return { user: createdUser, team: createdTeam };
  }

  /**
   * 초대코드 합류와 새 팀 생성은 상호 배타(스키마 refine으로 이미 보장됨).
   */
  async register(
    input: RegisterInput,
    clientType: 'web' | 'mobile' = 'web',
  ): Promise<{ payload: AuthPayload; issued: IssuedRefreshToken }> {
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
    const userData: NewUserData = {
      email: input.email,
      passwordHash,
      name: input.name,
    };

    try {
      const { user, team } = await this.prisma.$transaction(async (tx) => {
        if (input.inviteCode) {
          return this.joinTeamByInviteCode(tx, input.inviteCode, userData);
        }
        // teamName 경로 — refine으로 이 분기에선 teamName이 반드시 존재한다
        return this.createNewTeam(tx, input.teamName as string, userData);
      });

      return await this.buildAuthPayload(user, team, clientType);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new AppException(
          409,
          'EMAIL_TAKEN',
          '이미 사용 중인 이메일입니다.',
        );
      }
      throw e;
    }
  }

  /**
   * F6 소셜 로그인 콜백 — 3가지 분기(API.md 3장):
   * 1) 이미 연동된 OAuthAccount가 있으면 `state`를 무시하고 로그인 처리.
   * 2) 없고 이메일이 이미 비밀번호 계정으로 존재하면 자동 연동하지 않고 409(F6-5).
   * 3) 없으면 `state.intent`에 따라 register()와 동일한 초대코드/새팀 분기를 태우고
   *    `passwordHash: null` + `OAuthAccount` 행 생성을 같은 트랜잭션에 추가한다(F6-3).
   *
   * @throws AppException 409 `EMAIL_LINKED_TO_PASSWORD_ACCOUNT` · 404 `OAUTH_ACCOUNT_NOT_FOUND`
   *   (intent=login인데 연동 이력이 없는 경우) · 404 `INVALID_INVITE_CODE` · 409 `EMAIL_TAKEN`
   */
  async oauthLogin(
    profile: NormalizedOAuthProfile,
    state: OAuthStatePayload,
  ): Promise<{ payload: AuthPayload; issued: IssuedRefreshToken }> {
    const existingLink = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
      },
      include: { user: true },
    });

    if (existingLink) {
      const team = await this.prisma.team.findUniqueOrThrow({
        where: { id: existingLink.user.teamId },
      });
      return await this.buildAuthPayload(existingLink.user, team, state.client);
    }

    if (state.intent === 'login') {
      throw new AppException(
        404,
        'OAUTH_ACCOUNT_NOT_FOUND',
        '연동된 계정이 없습니다. 초대코드 또는 새 팀 생성으로 가입해주세요.',
      );
    }

    // F6-5 — 이미 비밀번호 계정으로 존재하는 이메일이면 자동 연동하지 않는다
    const existingUser = await this.prisma.user.findUnique({
      where: { email: profile.email },
    });
    if (existingUser?.passwordHash) {
      throw new AppException(
        409,
        'EMAIL_LINKED_TO_PASSWORD_ACCOUNT',
        '이미 이메일/비밀번호로 가입된 계정입니다. 이메일/비밀번호로 로그인해주세요.',
      );
    }

    const userData: NewUserData = {
      email: profile.email,
      passwordHash: null,
      name: profile.name,
    };

    try {
      const { user, team } = await this.prisma.$transaction(async (tx) => {
        const created =
          state.intent === 'join'
            ? await this.joinTeamByInviteCode(
                tx,
                state.inviteCode as string,
                userData,
              )
            : await this.createNewTeam(tx, state.teamName as string, userData);
        await tx.oAuthAccount.create({
          data: {
            userId: created.user.id,
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
          },
        });
        return created;
      });

      return await this.buildAuthPayload(user, team, state.client);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new AppException(
          409,
          'EMAIL_TAKEN',
          '이미 사용 중인 이메일입니다.',
        );
      }
      throw e;
    }
  }

  /**
   * 데모 계정(`email === 'admin'`)도 이 경로 그대로 통과한다 — 비밀번호 비교를 건너뛰는
   * 우회는 존재하지 않는다(CLAUDE.md 규약, SPEC NFR-S6).
   *
   * F6-6: 소셜 전용 계정(`passwordHash: null`)은 여기서 명시적으로 거부한다 — 우회 경로를
   * 새로 만드는 게 아니라, 애초에 이 계정엔 비교할 비밀번호 자체가 없다는 뜻이다.
   */
  async login(
    input: LoginInput,
    clientType: 'web' | 'mobile' = 'web',
  ): Promise<{ payload: AuthPayload; issued: IssuedRefreshToken }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    const invalidCreds = () =>
      new AppException(
        401,
        'INVALID_CREDENTIALS',
        '이메일 또는 비밀번호가 올바르지 않습니다.',
      );

    if (!user || !user.passwordHash) throw invalidCreds();

    const passwordOk = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordOk) throw invalidCreds();

    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: user.teamId },
    });
    return await this.buildAuthPayload(user, team, clientType);
  }

  /**
   * @returns 새 access token + 컨트롤러가 쿠키를 갱신할 때 쓸 원문/만료시각.
   * 재사용 탐지 시 AppException(401, 'TOKEN_REUSE_DETECTED')를 던진다(SC-14).
   */
  async refresh(presentedRaw: string): Promise<{
    accessToken: string;
    rawToken: string;
    expiresAt: Date;
  }> {
    const rotated = await this.refreshTokens.rotate(presentedRaw);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: rotated.userId },
    });
    const accessToken = this.signAccessToken({
      sub: user.id,
      teamId: user.teamId,
      role: user.role,
    });
    return {
      accessToken,
      rawToken: rotated.raw,
      expiresAt: rotated.expiresAt,
    };
  }

  async logout(presentedRaw: string | undefined): Promise<{ ok: true }> {
    await this.refreshTokens.revokeByPresentedToken(presentedRaw);
    return { ok: true };
  }

  async me(userId: string): Promise<{
    user: UserBrief;
    team: TeamBrief & { inviteCode: string | null };
    stats: { attendanceRate: number; momCountThisMonth: number };
  }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: user.teamId },
    });

    const opportunities = await this.prisma.match.count({
      where: { teamId: user.teamId, status: 'FINISHED' },
    });
    const attended = await this.prisma.attendanceCheck.count({
      where: { userId, match: { teamId: user.teamId, status: 'FINISHED' } },
    });
    const attendanceRate =
      opportunities > 0
        ? Math.round((attended / opportunities) * 100) / 100
        : 0;

    const now = new Date();
    const momCountThisMonth = await this.prisma.momAward.count({
      where: {
        userId,
        awardedAt: { gte: startOfMonth(now), lte: endOfMonth(now) },
      },
    });

    return {
      user: this.toUserBrief(user),
      // inviteCode는 ADMIN에게만 채운다(API.md 3장)
      team: {
        ...this.toTeamBrief(team),
        inviteCode: user.role === 'ADMIN' ? team.inviteCode : null,
      },
      stats: { attendanceRate, momCountThisMonth },
    };
  }
}
