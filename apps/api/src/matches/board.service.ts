/**
 * ⭐ GET /matches/:id/board — 매치 화면 전체 스냅샷이자 재연결 복구의 단일 경로(API.md 5장).
 *
 * 핵심 규약: 인원 수와 무관하게 고정된 쿼리 수(SC-21). DATA-MODEL 6-1의 6개 조회
 * (match·votes·checks·guests·assignments·games)는 하나의 `$transaction` 배치로 묶고,
 * 카운트·순위·다음 경기는 전부 메모리에서 `@match-mate/shared` 순수 함수로 계산한다.
 *
 * teamSplit/bracket 스냅샷 조립은 `team-split-view.util`/`bracket-view.util`(순수 함수)을
 * `TeamSplitService`/`BracketService`와 공유한다 — 저장된 배정·경기 로그에서 지표를
 * 결정론적으로 재계산할 수 있어 캐시가 필요 없다.
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { buildBracketSnapshot } from './bracket-view.util';
import { loadMomView } from './mom-view.util';
import { buildTeamSplitSnapshot } from './team-split-view.util';

const USER_BRIEF = {
  id: true,
  name: true,
  position: true,
  rating: true,
} as const;

@Injectable()
export class BoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getBoard(matchId: string, teamId: string, userId: string) {
    // ⭐ 6개 조회를 한 트랜잭션 배치로 묶는다 — 인원 수와 무관하게 고정 쿼리(SC-21)
    const [match, votes, checks, guests, assignments, games] =
      await this.prisma.$transaction([
        this.prisma.match.findFirst({
          where: { id: matchId, teamId },
          include: {
            team: {
              select: {
                lateGraceMinutes: true,
                jerseys: {
                  select: { squad: true, label: true, colorHex: true },
                },
                _count: { select: { users: true } },
              },
            },
          },
        }),
        this.prisma.attendanceVote.findMany({
          where: { matchId },
          include: { user: { select: USER_BRIEF } },
        }),
        this.prisma.attendanceCheck.findMany({ where: { matchId } }),
        this.prisma.matchGuest.findMany({ where: { matchId } }),
        this.prisma.teamAssignment.findMany({ where: { matchId } }),
        this.prisma.bracketGame.findMany({
          where: { matchId },
          orderBy: { gameNo: 'asc' },
        }),
      ]);

    if (!match) {
      // 팀 격리: 다른 팀의 매치 id는 존재 여부를 숨기기 위해 403이 아니라 404(NFR-P2)
      throw new AppException(404, 'NOT_FOUND', '매치를 찾을 수 없습니다.');
    }

    const attendance = this.buildAttendance(
      votes,
      guests,
      match.team._count.users,
      userId,
    );
    const checkin = this.buildCheckin(checks, userId);
    const teamSplit = this.buildTeamSplit(
      assignments,
      votes,
      guests,
      match.team.jerseys,
      match.teamsVersion,
    );
    const bracket = this.buildBracket(games, match.squadCount);
    const mom = await this.buildMom(
      {
        id: match.id,
        momStatus: match.momStatus,
        momRevealedAt: match.momRevealedAt,
      },
      checks.length,
      userId,
    );

    return {
      match: {
        id: match.id,
        kickoffAt: match.kickoffAt.toISOString(),
        status: match.status,
        venueName: match.venueName,
        lateGraceMinutes: match.team.lateGraceMinutes,
        teamsVersion: match.teamsVersion,
        squadCount: match.squadCount,
        momStatus: match.momStatus,
      },
      attendance,
      checkin,
      teamSplit,
      bracket,
      mom,
    };
  }

  private buildAttendance(
    votes: Array<{
      status: string;
      guestCount: number;
      updatedAt: Date;
      user: { id: string; name: string; position: string; rating: string };
    }>,
    guests: Array<{
      id: string;
      name: string;
      rating: string;
      position: string;
      invitedById: string;
    }>,
    totalMembers: number,
    userId: string,
  ) {
    const counts = {
      going: 0,
      notGoing: 0,
      undecided: 0,
      notVoted: 0,
      guests: guests.length,
      total: totalMembers,
    };
    for (const v of votes) {
      if (v.status === 'GOING') counts.going++;
      else if (v.status === 'NOT_GOING') counts.notGoing++;
      else counts.undecided++;
    }
    counts.notVoted = Math.max(0, totalMembers - votes.length);

    const guestInviterName = new Map(
      votes.map((v) => [v.user.id, v.user.name]),
    );
    const myVote = votes.find((v) => v.user.id === userId);

    return {
      counts,
      votes: votes.map((v) => ({
        user: v.user,
        status: v.status,
        guestCount: v.guestCount,
        updatedAt: v.updatedAt.toISOString(),
      })),
      guests: guests.map((g) => ({
        id: g.id,
        name: g.name,
        rating: g.rating,
        position: g.position,
        invitedBy: {
          id: g.invitedById,
          name: guestInviterName.get(g.invitedById) ?? '',
        },
      })),
      myVote: myVote
        ? { status: myVote.status, guestCount: myVote.guestCount }
        : null,
    };
  }

  private buildCheckin(
    checks: Array<{
      userId: string;
      checkedAt: Date;
      isLate: boolean;
      source: string;
    }>,
    userId: string,
  ) {
    return {
      checkedInCount: checks.length,
      lateCount: checks.filter((c) => c.isLate).length,
      myCheckedIn: checks.some((c) => c.userId === userId),
      items: checks.map((c) => ({
        userId: c.userId,
        checkedAt: c.checkedAt.toISOString(),
        isLate: c.isLate,
        source: c.source,
      })),
    };
  }

  /**
   * 배정 행에는 이름·포지션·레이팅이 없다(TeamAssignment는 userId/guestId만 가진다).
   * 이미 같은 배치에서 가져온 votes(투표자)·guests 목록에서 조인 없이 채운다 —
   * team-split 대상은 항상 GOING 투표자 + 게스트이므로 이 두 배열이 곧 룩업 테이블이다.
   * 실제 조립은 `TeamSplitService`와 공유하는 순수 함수(`buildTeamSplitSnapshot`)가 한다.
   */
  private buildTeamSplit(
    assignments: Array<{
      userId: string | null;
      guestId: string | null;
      squad: string;
      jerseyColorHex: string;
      powerSnapshot: unknown;
    }>,
    votes: Array<{
      user: { id: string; name: string; position: string; rating: string };
    }>,
    guests: Array<{
      id: string;
      name: string;
      rating: string;
      position: string;
    }>,
    jerseys: Array<{ squad: string; label: string; colorHex: string }>,
    teamsVersion: number,
  ) {
    const userBrief = new Map(votes.map((v) => [v.user.id, v.user]));
    const guestBrief = new Map(guests.map((g) => [g.id, g]));
    return buildTeamSplitSnapshot(
      assignments,
      userBrief,
      guestBrief,
      jerseys,
      teamsVersion,
    );
  }

  private buildBracket(
    games: Array<{
      gameNo: number;
      squadHome: string;
      squadAway: string;
      homeScore: number | null;
      awayScore: number | null;
      winnerSquad: string | null;
      needsReview: boolean;
    }>,
    squadCount: number | null,
  ) {
    return buildBracketSnapshot(games, squadCount);
  }

  private async buildMom(
    match: { id: string; momStatus: string; momRevealedAt: Date | null },
    eligibleCount: number,
    userId: string,
  ) {
    const secret = this.config.getOrThrow<string>('MOM_VOTE_SECRET');
    return loadMomView(this.prisma, secret, match, eligibleCount, userId);
  }
}
