/**
 * ⭐ GET /matches/:id/board — 매치 화면 전체 스냅샷이자 재연결 복구의 단일 경로(API.md 5장).
 *
 * 핵심 규약: 인원 수와 무관하게 고정된 쿼리 수(SC-21). DATA-MODEL 6-1의 6개 조회
 * (match·votes·checks·guests·assignments·games)는 하나의 `$transaction` 배치로 묶고,
 * 카운트·순위·다음 경기는 전부 메모리에서 `@match-mate/shared` 순수 함수로 계산한다.
 *
 * teamSplit(C-1)·bracket(C-2)·mom(C-3)은 아직 이 데이터를 쓰는 엔드포인트가 없어 이번
 * 배포에서는 항상 비어 있지만, 스키마에서 바로 읽어 조립하므로 해당 기능이 들어오는 순간
 * 이 엔드포인트는 별도 수정 없이 채워진다.
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MOM_MIN_VOTES_FOR_DISTRIBUTION,
  TARGET_POWER_STD,
  calcCost,
  calcStandings,
} from '@match-mate/shared';
import type { Position, Rating, Squad } from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { computeMomVoterHash } from '../common/mom-hash.util';
import { PrismaService } from '../prisma/prisma.service';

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
    if (assignments.length === 0) return null;

    const userBrief = new Map(votes.map((v) => [v.user.id, v.user]));
    const guestBrief = new Map(guests.map((g) => [g.id, g]));
    const jerseyLabel = new Map(jerseys.map((j) => [j.squad, j.label]));

    const squads: Squad[] = ['A', 'B', 'C'];
    const bySquad = new Map<Squad, typeof assignments>();
    for (const squad of squads) bySquad.set(squad, []);
    for (const a of assignments) {
      const bucket = bySquad.get(a.squad as Squad);
      if (bucket) bucket.push(a);
    }

    const squadResults = squads
      .filter((squad) => (bySquad.get(squad)?.length ?? 0) > 0)
      .map((squad) => {
        const members = (bySquad.get(squad) ?? []).map((a) => {
          const power = Number(a.powerSnapshot);
          if (a.userId) {
            const brief = userBrief.get(a.userId);
            return {
              kind: 'USER' as const,
              id: a.userId,
              name: brief?.name ?? '',
              position: (brief?.position ?? 'ALA') as Position,
              rating: (brief?.rating ?? 'B') as Rating,
              power,
            };
          }
          const brief = guestBrief.get(a.guestId as string);
          return {
            kind: 'GUEST' as const,
            id: a.guestId as string,
            name: brief?.name ?? '',
            position: (brief?.position ?? 'ALA') as Position,
            rating: (brief?.rating ?? 'B') as Rating,
            power,
          };
        });
        const meanPower =
          members.length > 0
            ? Math.round(
                (members.reduce((sum, m) => sum + m.power, 0) /
                  members.length) *
                  100,
              ) / 100
            : 0;
        return {
          squad,
          jersey: {
            label: jerseyLabel.get(squad) ?? squad,
            colorHex: (bySquad.get(squad)?.[0]?.jerseyColorHex as string) ?? '',
          },
          meanPower,
          needsTemporaryKeeper: !members.some((m) => m.position === 'GOLEIRO'),
          members,
        };
      });

    // powerStd·cost는 저장된 최종 배정에서 결정론적으로 재계산 가능하다(순수 함수).
    // iterations는 계산 "과정"의 속성이라 영속화 대상이 아니다 — team-split 응답/소켓
    // 이벤트가 그 값의 유일한 전달 경로이며, board 재조회 시에는 0으로 표기한다.
    const costBreakdown = calcCost(
      squadResults.map((s) => ({ squad: s.squad, members: s.members })),
    );

    return {
      teamsVersion,
      metrics: {
        powerStd: Math.round(costBreakdown.powerStd * 100) / 100,
        cost: Math.round(costBreakdown.cost * 100) / 100,
        iterations: 0,
        converged: costBreakdown.powerStd <= TARGET_POWER_STD,
      },
      squads: squadResults,
    };
  }

  private buildBracket(
    games: Array<{
      gameNo: number;
      squadHome: string;
      squadAway: string;
      homeScore: number | null;
      awayScore: number | null;
      winnerSquad: string | null;
    }>,
    squadCount: number | null,
  ) {
    const squads: Squad[] = squadCount === 2 ? ['A', 'B'] : ['A', 'B', 'C'];
    // calcStandings는 homeScore/awayScore가 null인 행을 내부에서 건너뛴다(rules.ts) — 필터 없이 그대로 넘긴다
    const standings =
      games.length > 0
        ? calcStandings(
            games.map((g) => ({
              squadHome: g.squadHome as Squad,
              squadAway: g.squadAway as Squad,
              homeScore: g.homeScore,
              awayScore: g.awayScore,
            })),
            squads,
          )
        : [];
    const nextGame = games.find((g) => g.homeScore == null) ?? null;

    return {
      games: games.map((g) => ({
        gameNo: g.gameNo,
        home: g.squadHome,
        away: g.squadAway,
        homeScore: g.homeScore,
        awayScore: g.awayScore,
        winner: g.winnerSquad,
      })),
      nextGame: nextGame
        ? {
            gameNo: nextGame.gameNo,
            home: nextGame.squadHome,
            away: nextGame.squadAway,
          }
        : null,
      standings,
    };
  }

  private async buildMom(
    match: { id: string; momStatus: string; momRevealedAt: Date | null },
    eligibleCount: number,
    userId: string,
  ) {
    if (match.momStatus === 'NOT_OPEN') {
      return {
        status: match.momStatus,
        votedCount: 0,
        eligibleCount,
        iVoted: false,
        result: null,
      };
    }

    const secret = this.config.getOrThrow<string>('MOM_VOTE_SECRET');
    const myHash = computeMomVoterHash(secret, match.id, userId);
    const [votedCount, myVote] = await Promise.all([
      this.prisma.momVote.count({ where: { matchId: match.id } }),
      this.prisma.momVote.findUnique({
        where: { matchId_voterHash: { matchId: match.id, voterHash: myHash } },
      }),
    ]);

    if (match.momStatus === 'OPEN') {
      return {
        status: match.momStatus,
        votedCount,
        eligibleCount,
        iVoted: Boolean(myVote),
        result: null,
      };
    }

    // REVEALED | SKIPPED — 확정된 수상 기록만 읽는다(votes 원본은 재노출하지 않는다)
    const awards = await this.prisma.momAward.findMany({
      where: { matchId: match.id },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { voteCount: 'desc' },
    });
    const totalVotes = awards.reduce((sum, a) => sum + a.voteCount, 0);
    const maxVotes = awards[0]?.voteCount ?? 0;
    const winners = awards
      .filter((a) => a.voteCount === maxVotes)
      .map((a) => ({ user: a.user, voteCount: a.voteCount }));
    const distribution =
      totalVotes >= MOM_MIN_VOTES_FOR_DISTRIBUTION
        ? awards.map((a) => ({ user: a.user, voteCount: a.voteCount }))
        : null;

    return {
      status: match.momStatus,
      votedCount,
      eligibleCount,
      iVoted: Boolean(myVote),
      result:
        awards.length > 0
          ? {
              revealedAt: match.momRevealedAt?.toISOString() ?? null,
              totalVotes,
              winners,
              distribution,
            }
          : { totalVotes: 0, winners: [], distribution: null },
    };
  }
}
