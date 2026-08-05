/**
 * 월간 MOM 랭킹 · 기간별 출석률 랭킹(API.md 10장). 둘 다 groupBy/집계 쿼리 1회 +
 * 유저 조회 1회 = 2쿼리로 끝난다 — N명당 별도 조회를 만들지 않는다(DATA-MODEL 4-2·4-3).
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlayerStatsRepository } from '../stats/player-stats.repository';

const DEFAULT_ATTENDANCE_WINDOW_DAYS = 90;

@Injectable()
export class RankingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly playerStats: PlayerStatsRepository,
  ) {}

  /** month 생략 시 이번 달(UTC 기준)을 쓴다. */
  async momRanking(teamId: string, month?: string) {
    const now = new Date();
    const [year, mon] = month
      ? (month.split('-').map(Number) as [number, number])
      : [now.getUTCFullYear(), now.getUTCMonth() + 1];
    const from = new Date(Date.UTC(year, mon - 1, 1));
    const to = new Date(Date.UTC(year, mon, 1));

    const groups = await this.prisma.momAward.groupBy({
      by: ['userId'],
      where: { teamId, awardedAt: { gte: from, lt: to } },
      _count: { _all: true },
    });
    groups.sort((a, b) => b._count._all - a._count._all);

    const users = await this.prisma.user.findMany({
      where: { id: { in: groups.map((g) => g.userId) } },
      select: { id: true, name: true },
    });
    const userById = new Map(users.map((u) => [u.id, u]));

    return {
      month: `${year}-${String(mon).padStart(2, '0')}`,
      items: groups.map((g, i) => ({
        rank: i + 1,
        user: userById.get(g.userId) ?? { id: g.userId, name: '' },
        momCount: g._count._all,
      })),
    };
  }

  /** from/to 생략 시 최근 90일을 쓴다. */
  async attendanceRanking(teamId: string, from?: string, to?: string) {
    const toDate = to ? new Date(to) : new Date();
    const fromDate = from
      ? new Date(from)
      : new Date(
          toDate.getTime() - DEFAULT_ATTENDANCE_WINDOW_DAYS * 86_400_000,
        );

    const rows = await this.playerStats.loadAttendanceRanking(
      teamId,
      fromDate,
      toDate,
    );
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.userId) } },
      select: { id: true, name: true },
    });
    const userById = new Map(users.map((u) => [u.id, u]));

    const items = rows
      .map((r) => ({
        user: userById.get(r.userId) ?? { id: r.userId, name: '' },
        attended: r.attended,
        opportunities: r.opportunities,
        rate:
          r.opportunities > 0
            ? Math.round((r.attended / r.opportunities) * 100) / 100
            : 0,
        lateCount: r.lateCount,
      }))
      .sort((a, b) => b.rate - a.rate || b.attended - a.attended)
      .map((item, i) => ({ rank: i + 1, ...item }));

    return { items };
  }

  /**
   * F8-e — 출석 현황 그리드(연도×멤버). 팀이 실제 쓰던 구글시트의 "이름×날짜 1/0 표"를
   * `AttendanceCheck`(F1-5, 실제 체크인) 집계로 대체한다 — 새 쓰기 액션 없음, 조회 전용.
   * year 생략 시 이번 해(UTC 기준)를 쓴다.
   */
  async attendanceGrid(teamId: string, year?: number) {
    const y = year ?? new Date().getUTCFullYear();
    const from = new Date(Date.UTC(y, 0, 1));
    const to = new Date(Date.UTC(y + 1, 0, 1));

    const [matches, members] = await Promise.all([
      this.prisma.match.findMany({
        where: { teamId, kickoffAt: { gte: from, lt: to } },
        select: { id: true, kickoffAt: true },
        orderBy: { kickoffAt: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { teamId },
        select: { id: true, name: true },
        orderBy: { joinedAt: 'asc' },
      }),
    ]);

    const checks = await this.prisma.attendanceCheck.findMany({
      where: { matchId: { in: matches.map((m) => m.id) } },
      select: { matchId: true, userId: true },
    });
    const checkedByUser = new Map<string, Set<string>>();
    for (const c of checks) {
      const set = checkedByUser.get(c.userId) ?? new Set<string>();
      set.add(c.matchId);
      checkedByUser.set(c.userId, set);
    }

    return {
      matches: matches.map((m) => ({
        id: m.id,
        kickoffAt: m.kickoffAt.toISOString(),
      })),
      members: members.map((u) => {
        const checkedSet = checkedByUser.get(u.id) ?? new Set<string>();
        return {
          user: { id: u.id, name: u.name },
          checkedMatchIds: [...checkedSet],
          total: checkedSet.size,
        };
      }),
    };
  }

  /**
   * F3-7 — 시즌 득점왕 랭킹. GameGoal을 scorerUserId 기준으로 COUNT하고, 같은 조건에서
   * assistUserId COUNT를 곁들인다(기존 MOM/출석 랭킹과 동일하게 회원만 대상 — 게스트는
   * 그 매치 스코어엔 들어가지만 시즌 랭킹 순위에는 없다). from/to 생략 시 팀 전체 기간을 본다.
   */
  async goalRanking(teamId: string, from?: string, to?: string) {
    const kickoffAt =
      from || to
        ? {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to) } : {}),
          }
        : undefined;
    const gameMatchFilter = { game: { match: { teamId, kickoffAt } } };

    const [goalGroups, assistGroups] = await Promise.all([
      this.prisma.gameGoal.groupBy({
        by: ['scorerUserId'],
        where: { ...gameMatchFilter, scorerUserId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.gameGoal.groupBy({
        by: ['assistUserId'],
        where: { ...gameMatchFilter, assistUserId: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const goalsByUser = new Map(
      goalGroups.map((g) => [g.scorerUserId as string, g._count._all]),
    );
    const assistsByUser = new Map(
      assistGroups.map((g) => [g.assistUserId as string, g._count._all]),
    );
    const userIds = new Set([...goalsByUser.keys(), ...assistsByUser.keys()]);

    const users = await this.prisma.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { id: true, name: true },
    });
    const userById = new Map(users.map((u) => [u.id, u]));

    const items = [...userIds]
      .map((userId) => ({
        user: userById.get(userId) ?? { id: userId, name: '' },
        goals: goalsByUser.get(userId) ?? 0,
        assists: assistsByUser.get(userId) ?? 0,
      }))
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
      .map((item, i) => ({ rank: i + 1, ...item }));

    return { items };
  }
}
