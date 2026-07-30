/**
 * 참석 투표 · 미투표자 · 게스트 조정 · 출석 체크(F1). 체크인은 discriminatedUnion 3소스가
 * 엔드포인트 하나로 수렴한다(F1-5). 지각 판정은 체크 시점에 계산해 행에 확정 저장한다(F1-6).
 */
import { Injectable } from '@nestjs/common';
import type {
  CheckinInput,
  GuestUpdateInput,
  VoteInput,
} from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { computeMomVoterHash } from '../common/mom-hash.util';
import { ConfigService } from '@nestjs/config';
import { MatchGateway } from '../realtime/match.gateway';
import { PrismaService } from '../prisma/prisma.service';

const GUEST_DEFAULTS = {
  name: '게스트',
  rating: 'B' as const,
  position: 'ALA' as const,
};

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: MatchGateway,
    private readonly config: ConfigService,
  ) {}

  private async findOwnedMatch(teamId: string, matchId: string) {
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, teamId },
    });
    if (!match)
      throw new AppException(404, 'NOT_FOUND', '매치를 찾을 수 없습니다.');
    return match;
  }

  private async computeCounts(matchId: string, teamId: string) {
    const [totalMembers, voteGroups, guestCount] = await Promise.all([
      this.prisma.user.count({ where: { teamId } }),
      this.prisma.attendanceVote.groupBy({
        by: ['status'],
        where: { matchId },
        _count: { _all: true },
      }),
      this.prisma.matchGuest.count({ where: { matchId } }),
    ]);
    const counts = {
      going: 0,
      notGoing: 0,
      undecided: 0,
      notVoted: 0,
      guests: guestCount,
      total: totalMembers,
    };
    let voted = 0;
    for (const g of voteGroups) {
      voted += g._count._all;
      if (g.status === 'GOING') counts.going = g._count._all;
      else if (g.status === 'NOT_GOING') counts.notGoing = g._count._all;
      else counts.undecided = g._count._all;
    }
    counts.notVoted = Math.max(0, totalMembers - voted);
    return counts;
  }

  /**
   * 트랜잭션: 투표 upsert + `guestCount`에 맞춰 MatchGuest 행 수 동기화.
   * `status !== 'GOING'`이면 내 게스트는 전부 삭제한다(DATA-MODEL 3장 규칙).
   */
  async vote(
    teamId: string,
    matchId: string,
    userId: string,
    input: VoteInput,
  ) {
    const match = await this.findOwnedMatch(teamId, matchId);
    if (match.status !== 'SCHEDULED' && match.status !== 'LIVE') {
      throw new AppException(
        400,
        'INVALID_STATE',
        '지금은 투표할 수 없는 매치 상태입니다.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.attendanceVote.upsert({
        where: { matchId_userId: { matchId, userId } },
        create: {
          matchId,
          userId,
          status: input.status,
          guestCount: input.guestCount,
        },
        update: { status: input.status, guestCount: input.guestCount },
      });

      const existingGuests = await tx.matchGuest.findMany({
        where: { matchId, invitedById: userId },
        orderBy: { createdAt: 'asc' },
      });

      if (input.status !== 'GOING') {
        if (existingGuests.length > 0) {
          await tx.matchGuest.deleteMany({
            where: { matchId, invitedById: userId },
          });
        }
        return;
      }

      if (existingGuests.length > input.guestCount) {
        const toRemove = existingGuests
          .slice(input.guestCount)
          .map((g) => g.id);
        await tx.matchGuest.deleteMany({ where: { id: { in: toRemove } } });
      } else if (existingGuests.length < input.guestCount) {
        const toCreate = input.guestCount - existingGuests.length;
        await tx.matchGuest.createMany({
          data: Array.from({ length: toCreate }, () => ({
            matchId,
            invitedById: userId,
            ...GUEST_DEFAULTS,
          })),
        });
      }
    });

    const [counts, guests] = await Promise.all([
      this.computeCounts(matchId, teamId),
      this.prisma.matchGuest.findMany({ where: { matchId } }),
    ]);

    this.gateway.emitAttendanceUpdated({
      matchId,
      counts,
      changed: { userId, status: input.status, guestCount: input.guestCount },
      guests: guests.map((g) => ({
        id: g.id,
        name: g.name,
        rating: g.rating,
        position: g.position,
      })),
    });

    return {
      myVote: { status: input.status, guestCount: input.guestCount },
      counts,
    };
  }

  async nonVoters(teamId: string, matchId: string) {
    await this.findOwnedMatch(teamId, matchId);
    const voted = await this.prisma.attendanceVote.findMany({
      where: { matchId },
      select: { userId: true },
    });
    const votedIds = voted.map((v) => v.userId);
    const items = await this.prisma.user.findMany({
      where: { teamId, id: { notIn: votedIds } },
      select: { id: true, name: true },
    });
    return { items, count: items.length };
  }

  async updateGuest(
    teamId: string,
    matchId: string,
    guestId: string,
    input: GuestUpdateInput,
  ) {
    await this.findOwnedMatch(teamId, matchId);
    const guest = await this.prisma.matchGuest.findFirst({
      where: { id: guestId, matchId },
    });
    if (!guest)
      throw new AppException(404, 'NOT_FOUND', '게스트를 찾을 수 없습니다.');

    await this.prisma.matchGuest.update({
      where: { id: guestId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.rating !== undefined ? { rating: input.rating } : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
      },
    });

    const [counts, guests] = await Promise.all([
      this.computeCounts(matchId, teamId),
      this.prisma.matchGuest.findMany({ where: { matchId } }),
    ]);
    this.gateway.emitAttendanceUpdated({
      matchId,
      counts,
      changed: null,
      guests: guests.map((g) => ({
        id: g.id,
        name: g.name,
        rating: g.rating,
        position: g.position,
      })),
    });

    return { ok: true };
  }

  /**
   * 3소스(SELF/ADMIN/GEOFENCE)가 이 메서드 하나로 수렴한다(F1-5). GEOFENCE는 Phase 2 자리라
   * 지금은 400 NOT_IMPLEMENTED를 반환한다.
   */
  async checkin(
    teamId: string,
    matchId: string,
    actor: { userId: string; role: string },
    input: CheckinInput,
  ) {
    if (input.source === 'GEOFENCE') {
      throw new AppException(
        400,
        'NOT_IMPLEMENTED',
        '위치 기반 자동 출석은 Phase 2 예정 기능입니다.',
      );
    }

    const match = await this.findOwnedMatch(teamId, matchId);

    let targetUserId: string;
    if (input.source === 'SELF') {
      targetUserId = actor.userId;
    } else {
      if (actor.role !== 'ADMIN') {
        throw new AppException(
          403,
          'FORBIDDEN',
          '관리자만 대리 체크할 수 있습니다.',
        );
      }
      const target = await this.prisma.user.findFirst({
        where: { id: input.userId, teamId },
      });
      if (!target)
        throw new AppException(
          404,
          'NOT_FOUND',
          '해당 팀원을 찾을 수 없습니다.',
        );
      targetUserId = target.id;
    }

    const existing = await this.prisma.attendanceCheck.findUnique({
      where: { matchId_userId: { matchId, userId: targetUserId } },
    });
    if (existing) {
      // 중복 체크는 200 멱등 — 모바일 재시도가 새 상태를 덮어쓰지 않는다(API.md 6장)
      const [checkedInCount, lateCount] = await this.checkinCounts(matchId);
      return {
        userId: existing.userId,
        checkedAt: existing.checkedAt.toISOString(),
        isLate: existing.isLate,
        source: existing.source,
        checkedInCount,
        lateCount,
      };
    }

    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: teamId },
      select: { lateGraceMinutes: true },
    });
    const checkedAt = new Date();
    const isLate =
      checkedAt.getTime() >
      match.kickoffAt.getTime() + team.lateGraceMinutes * 60_000;

    const created = await this.prisma.attendanceCheck.create({
      data: {
        matchId,
        userId: targetUserId,
        checkedAt,
        isLate,
        source: input.source,
        checkedById: input.source === 'ADMIN' ? actor.userId : null,
      },
    });

    const [checkedInCount, lateCount] = await this.checkinCounts(matchId);
    this.gateway.emitCheckinUpdated({
      matchId,
      checkedInCount,
      lateCount,
      changed: {
        userId: created.userId,
        checkedAt: created.checkedAt.toISOString(),
        isLate: created.isLate,
        source: created.source,
      },
    });

    return {
      userId: created.userId,
      checkedAt: created.checkedAt.toISOString(),
      isLate: created.isLate,
      source: created.source,
      checkedInCount,
      lateCount,
    };
  }

  async deleteCheckin(teamId: string, matchId: string, targetUserId: string) {
    await this.findOwnedMatch(teamId, matchId);
    const deleted = await this.prisma.attendanceCheck.deleteMany({
      where: { matchId, userId: targetUserId },
    });

    // 비식별 상태라 "이 사람이 투표했는가"는 해시로만 확인할 수 있다(P-4) — 되돌릴 수는 없다
    const secret = this.config.getOrThrow<string>('MOM_VOTE_SECRET');
    const hash = computeMomVoterHash(secret, matchId, targetUserId);
    const momVoteExists = await this.prisma.momVote.findUnique({
      where: { matchId_voterHash: { matchId, voterHash: hash } },
    });

    if (deleted.count > 0) {
      const [checkedInCount, lateCount] = await this.checkinCounts(matchId);
      this.gateway.emitCheckinUpdated({
        matchId,
        checkedInCount,
        lateCount,
        changed: {
          userId: targetUserId,
          checkedAt: new Date().toISOString(),
          isLate: false,
          source: 'ADMIN',
          removed: true,
        },
      });
    }

    return {
      ok: true,
      ...(momVoteExists ? { warning: 'MOM_VOTE_EXISTS' as const } : {}),
    };
  }

  private async checkinCounts(matchId: string): Promise<[number, number]> {
    const [checkedInCount, lateCount] = await Promise.all([
      this.prisma.attendanceCheck.count({ where: { matchId } }),
      this.prisma.attendanceCheck.count({ where: { matchId, isLate: true } }),
    ]);
    return [checkedInCount, lateCount];
  }
}
