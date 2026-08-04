/**
 * Refresh 토큰 발급·회전·재사용 탐지(ARCHITECTURE 3-2). 이 파일이 SC-14의 구현 본체다.
 *
 * 저장은 원문이 아니라 sha256(token) — DB가 유출돼도 토큰을 그대로 재사용할 수 없다.
 * 같은 로그인에서 파생된 토큰은 familyId로 묶이고, 이미 revoke된 토큰이 다시 제시되면
 * "탈취된 토큰이 돌아다닌다"는 신호로 보고 패밀리 전체를 폐기한다.
 */
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';

export interface IssuedRefreshToken {
  raw: string;
  familyId: string;
  expiresAt: Date;
}

export interface RotatedRefreshToken extends IssuedRefreshToken {
  userId: string;
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

@Injectable()
export class RefreshTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private ttlMs(): number {
    const days = this.config.get<number>('REFRESH_TTL_DAYS', 14);
    return days * 24 * 60 * 60 * 1000;
  }

  /**
   * 로그인/회원가입 시 새 토큰 계보(family)를 하나 시작한다.
   * `clientType`은 이 토큰이 웹 쿠키용인지 모바일 바디 전달용인지 기록만 한다
   * (회전·재사용 탐지 로직은 클라이언트 종류와 무관하게 동일하다).
   */
  async issueFamily(
    userId: string,
    clientType: 'web' | 'mobile' = 'web',
  ): Promise<IssuedRefreshToken> {
    const raw = randomBytes(32).toString('base64url');
    const familyId = randomUUID();
    const expiresAt = new Date(Date.now() + this.ttlMs());

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(raw),
        familyId,
        expiresAt,
        clientType,
      },
    });

    return { raw, familyId, expiresAt };
  }

  /**
   * 제시된 refresh 토큰을 검증하고 회전시킨다.
   *
   * @throws AppException 401 — 토큰 없음/만료. `code: 'TOKEN_REUSE_DETECTED'`면 재사용 탐지.
   */
  async rotate(presentedRaw: string): Promise<RotatedRefreshToken> {
    const tokenHash = hashToken(presentedRaw);
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!row) {
      throw new AppException(
        401,
        'UNAUTHORIZED',
        '유효하지 않은 refresh 토큰입니다.',
      );
    }

    if (row.revokedAt) {
      // ⭐ 이미 폐기된 토큰이 다시 제시됨 = 탈취 의심 신호. 계보 전체를 끊는다.
      await this.revokeFamily(row.familyId);
      throw new AppException(
        401,
        'TOKEN_REUSE_DETECTED',
        '재사용이 감지되어 모든 세션이 종료되었습니다. 다시 로그인해주세요.',
      );
    }

    if (row.expiresAt.getTime() < Date.now()) {
      throw new AppException(401, 'UNAUTHORIZED', '만료된 refresh 토큰입니다.');
    }

    const raw = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlMs());

    const newRow = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: row.userId,
          tokenHash: hashToken(raw),
          familyId: row.familyId,
          expiresAt,
        },
      });
      await tx.refreshToken.update({
        where: { id: row.id },
        data: { revokedAt: new Date(), replacedById: created.id },
      });
      return created;
    });

    return {
      raw,
      familyId: newRow.familyId,
      expiresAt: newRow.expiresAt,
      userId: row.userId,
    };
  }

  /** familyId 전체를 폐기한다(재사용 탐지 시 · 로그아웃 시 재사용). */
  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** 로그아웃: 제시된 토큰이 속한 패밀리를 폐기한다. 토큰이 없거나 못 찾아도 멱등하게 통과. */
  async revokeByPresentedToken(
    presentedRaw: string | undefined,
  ): Promise<void> {
    if (!presentedRaw) return;
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(presentedRaw) },
    });
    if (!row) return;
    await this.revokeFamily(row.familyId);
  }
}
