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
}
