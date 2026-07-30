/**
 * 회원가입(초대코드 합류 | 새 팀 생성) · 로그인 · refresh · logout · me.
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
import {
  RefreshTokenService,
  type IssuedRefreshToken,
} from './refresh-token.service';

const BCRYPT_COST = 10;

const DEFAULT_JERSEYS = [
  { squad: 'A' as const, label: '주황', colorHex: '#F97316' },
  { squad: 'B' as const, label: '검정', colorHex: '#111827' },
  { squad: 'C' as const, label: '형광', colorHex: '#A3E635' },
];

export type ClientType = 'web' | 'mobile';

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
  refreshToken?: string;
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
    clientType: ClientType,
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
      ...(clientType === 'mobile' ? { refreshToken: issued.raw } : {}),
    };
    return { payload, issued };
  }

  /**
   * 초대코드 합류와 새 팀 생성은 상호 배타(스키마 refine으로 이미 보장됨).
   * 새 팀 생성은 초대코드·조끼 색·생성자 ADMIN 부여를 한 트랜잭션으로 묶는다(B-3).
   */
  async register(
    input: RegisterInput,
    clientType: ClientType,
  ): Promise<{ payload: AuthPayload; issued: IssuedRefreshToken }> {
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

    try {
      const { user, team } = await this.prisma.$transaction(async (tx) => {
        if (input.inviteCode) {
          const existingTeam = await tx.team.findUnique({
            where: { inviteCode: input.inviteCode },
          });
          // 코드 존재 여부를 유추당하지 않도록 메시지를 단일화한다(API.md 3장)
          if (!existingTeam) {
            throw new AppException(
              404,
              'INVALID_INVITE_CODE',
              '유효하지 않은 초대코드입니다.',
            );
          }
          const createdUser = await tx.user.create({
            data: {
              teamId: existingTeam.id,
              email: input.email,
              passwordHash,
              name: input.name,
              role: 'MEMBER',
            },
          });
          return { user: createdUser, team: existingTeam };
        }

        // teamName 경로 — refine으로 이 분기에선 teamName이 반드시 존재한다
        const createdTeam = await tx.team.create({
          data: {
            name: input.teamName as string,
            inviteCode: generateInviteCode(),
            jerseys: { createMany: { data: DEFAULT_JERSEYS } },
          },
        });
        const createdUser = await tx.user.create({
          data: {
            teamId: createdTeam.id,
            email: input.email,
            passwordHash,
            name: input.name,
            role: 'ADMIN',
          },
        });
        return { user: createdUser, team: createdTeam };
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
   * 데모 계정(`email === 'admin'`)도 이 경로 그대로 통과한다 — 비밀번호 비교를 건너뛰는
   * 우회는 존재하지 않는다(CLAUDE.md 규약, SPEC NFR-S6).
   */
  async login(
    input: LoginInput,
    clientType: ClientType,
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

    if (!user) throw invalidCreds();

    const passwordOk = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordOk) throw invalidCreds();

    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: user.teamId },
    });
    return await this.buildAuthPayload(user, team, clientType);
  }

  /**
   * @returns 새 access token(+모바일이면 refreshToken 바디) + 컨트롤러가 쿠키를 갱신할 때 쓸 원문/만료시각.
   * 재사용 탐지 시 AppException(401, 'TOKEN_REUSE_DETECTED')를 던진다(SC-14).
   */
  async refresh(
    presentedRaw: string,
    clientType: ClientType,
  ): Promise<{
    accessToken: string;
    refreshToken?: string;
    rawToken: string;
    expiresAt: Date;
  }> {
    const rotated = await this.refreshTokens.rotate(presentedRaw, clientType);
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
      ...(clientType === 'mobile' ? { refreshToken: rotated.raw } : {}),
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
