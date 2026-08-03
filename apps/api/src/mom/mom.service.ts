/**
 * ⭐ MOM(Man of the Match) 익명 투표(API.md 9장 · SPEC F4 · PLAN C-3).
 * 투표자와 유저를 의도적으로 끊는다 — `MomVote`에는 userId가 없고 HMAC 해시만 있다.
 * 개봉은 "마지막 투표"와 "1분마다 도는 스케줄러" 둘 다 같은 `tryReveal()`을 호출하고,
 * 조건부 UPDATE(`WHERE momStatus='OPEN'`)로 단 한쪽만 실제 개봉을 수행한다(SC-13).
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { MOM_MIN_VOTES_FOR_DISTRIBUTION } from '@match-mate/shared';
import type { MomVoteInput } from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { computeMomVoterHash } from '../common/mom-hash.util';
import { MatchGateway } from '../realtime/match.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client.js';
import { loadMomView } from '../matches/mom-view.util';

/** 마지막 투표가 endedAt 이후 이만큼 지나면 스케줄러가 강제 개봉한다(API.md 9장) */
const REVEAL_GRACE_MS = 30 * 60_000;

@Injectable()
export class MomService {
  private readonly logger = new Logger(MomService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly gateway: MatchGateway,
  ) {}

  private async findOwnedMatch(teamId: string, matchId: string) {
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, teamId },
    });
    if (!match)
      throw new AppException(404, 'NOT_FOUND', '매치를 찾을 수 없습니다.');
    return match;
  }

  private getSecret(): string {
    return this.config.getOrThrow<string>('MOM_VOTE_SECRET');
  }

  async getMom(teamId: string, matchId: string, userId: string) {
    const match = await this.findOwnedMatch(teamId, matchId);
    const eligibleCount = await this.prisma.attendanceCheck.count({
      where: { matchId },
    });
    return loadMomView(
      this.prisma,
      this.getSecret(),
      match,
      eligibleCount,
      userId,
    );
  }

  /**
   * 자격 검사 3종(내 출석 체크 존재 · 본인 아님 · 대상도 출석자) → 비식별 해시 삽입 →
   * 전원 완료 시 즉시 개봉 시도. 응답에 내가 누굴 찍었는지는 절대 담기지 않는다.
   */
  async vote(
    teamId: string,
    matchId: string,
    userId: string,
    input: MomVoteInput,
  ) {
    const match = await this.findOwnedMatch(teamId, matchId);
    if (match.momStatus !== 'OPEN') {
      throw new AppException(
        400,
        'MOM_NOT_OPEN',
        '지금은 MOM 투표 기간이 아닙니다.',
      );
    }

    const [myCheck, targetCheck] = await Promise.all([
      this.prisma.attendanceCheck.findUnique({
        where: { matchId_userId: { matchId, userId } },
      }),
      this.prisma.attendanceCheck.findUnique({
        where: { matchId_userId: { matchId, userId: input.targetId } },
      }),
    ]);
    if (!myCheck) {
      throw new AppException(
        422,
        'NOT_ELIGIBLE',
        '출석 체크한 사람만 투표할 수 있습니다.',
      );
    }
    if (input.targetId === userId) {
      throw new AppException(
        422,
        'NOT_ELIGIBLE',
        '본인에게는 투표할 수 없습니다.',
      );
    }
    if (!targetCheck) {
      throw new AppException(
        422,
        'NOT_ELIGIBLE',
        '출석하지 않은 선수에게는 투표할 수 없습니다.',
      );
    }

    const voterHash = computeMomVoterHash(this.getSecret(), matchId, userId);
    try {
      await this.prisma.momVote.create({
        data: { matchId, voterHash, targetId: input.targetId },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new AppException(409, 'ALREADY_VOTED', '이미 투표했습니다.');
      }
      throw e;
    }

    const [votedCount, eligibleCount] = await Promise.all([
      this.prisma.momVote.count({ where: { matchId } }),
      this.prisma.attendanceCheck.count({ where: { matchId } }),
    ]);
    this.gateway.emitMomProgress({ matchId, votedCount, eligibleCount });

    if (votedCount >= eligibleCount) {
      await this.tryReveal(matchId);
    }

    return { votedCount, eligibleCount, iVoted: true };
  }

  /**
   * 개봉 선점 — 조건부 UPDATE(`WHERE momStatus='OPEN'`)가 1행을 갱신한 호출자만 실제로
   * 집계·시상·emit을 수행한다. 마지막 투표 요청과 스케줄러가 동시에 불러도 안전하다(SC-13).
   * 투표 0건이면 `SKIPPED`로 닫고 emit하지 않는다.
   */
  async tryReveal(matchId: string): Promise<void> {
    const claimed = await this.prisma.match.updateMany({
      where: { id: matchId, momStatus: 'OPEN' },
      data: { momStatus: 'REVEALED', momRevealedAt: new Date() },
    });
    if (claimed.count === 0) return; // 이미 다른 호출자가 선점함

    const revealed = await this.prisma.$transaction(async (tx) => {
      const tally = await tx.momVote.groupBy({
        by: ['targetId'],
        where: { matchId },
        _count: { _all: true },
        orderBy: { _count: { targetId: 'desc' } },
      });

      if (tally.length === 0) {
        await tx.match.update({
          where: { id: matchId },
          data: { momStatus: 'SKIPPED' },
        });
        return null;
      }

      const match = await tx.match.findUniqueOrThrow({
        where: { id: matchId },
        select: { teamId: true, momRevealedAt: true },
      });
      const maxVotes = tally[0]._count._all;
      // 동률이면 전원 공동 수상 — 임의 타이브레이킹을 넣지 않는다(F4-6)
      const winners = tally.filter((t) => t._count._all === maxVotes);

      await tx.momAward.createMany({
        data: winners.map((w) => ({
          matchId,
          teamId: match.teamId,
          userId: w.targetId,
          voteCount: w._count._all,
          awardedAt: match.momRevealedAt ?? new Date(),
        })),
      });

      const users = await tx.user.findMany({
        where: { id: { in: tally.map((t) => t.targetId) } },
        select: { id: true, name: true },
      });

      return {
        tally,
        winners,
        users,
        revealedAt: match.momRevealedAt ?? new Date(),
      };
    });

    if (!revealed) return; // SKIPPED — emit 없음

    const { tally, winners, users, revealedAt } = revealed;
    const totalVotes = tally.reduce((sum, t) => sum + t._count._all, 0);
    const userById = new Map(users.map((u) => [u.id, u]));

    this.gateway.emitMomRevealed({
      matchId,
      revealedAt: revealedAt.toISOString(),
      totalVotes,
      winners: winners.map((w) => ({
        user: userById.get(w.targetId) ?? { id: w.targetId, name: '' },
        voteCount: w._count._all,
      })),
      distribution:
        totalVotes >= MOM_MIN_VOTES_FOR_DISTRIBUTION
          ? tally.map((t) => ({
              user: userById.get(t.targetId) ?? { id: t.targetId, name: '' },
              voteCount: t._count._all,
            }))
          : null,
    });
  }

  /** 매 1분 — 종료 후 30분이 지나도록 열려 있는 MOM을 강제 개봉한다(부분 인덱스 I7 대상) */
  @Cron('*/1 * * * *', { name: 'revealDueMomVotes' })
  async revealDueMomVotes(): Promise<{ processed: number }> {
    const due = await this.prisma.match.findMany({
      where: {
        momStatus: 'OPEN',
        endedAt: { lte: new Date(Date.now() - REVEAL_GRACE_MS) },
      },
      select: { id: true },
    });
    for (const m of due) {
      await this.tryReveal(m.id);
    }
    if (due.length > 0) {
      this.logger.log(`revealDueMomVotes: ${due.length}건 강제 개봉 시도`);
    }
    return { processed: due.length };
  }
}
