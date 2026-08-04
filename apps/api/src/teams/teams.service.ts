/** 팀 설정 · 멤버 관리(API.md 4장). 팀 스코프 규약: 멤버 대상 쿼리는 항상 teamId를 물고 다닌다. */
import { Injectable } from '@nestjs/common';
import { STATS_WINDOW_MATCHES } from '@match-mate/shared';
import type {
  UpdateJerseysInput,
  UpdateMemberInput,
  UpdateTeamInput,
} from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { PlayerStatsRepository } from '../stats/player-stats.repository';
import { generateInviteCode } from '../auth/invite-code.util';

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly playerStats: PlayerStatsRepository,
  ) {}

  async getMyTeam(teamId: string) {
    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: teamId },
      include: { jerseys: { orderBy: { squad: 'asc' } } },
    });
    return {
      id: team.id,
      name: team.name,
      isDemo: team.isDemo,
      regular:
        team.regularWeekday == null
          ? null
          : {
              weekday: team.regularWeekday,
              time: team.regularTime,
              venueName: team.regularVenueName,
              venueAddress: team.regularVenueAddr,
            },
      timezone: team.timezone,
      lateGraceMinutes: team.lateGraceMinutes,
      monthlyDuesAmount: team.monthlyDuesAmount,
      jerseys: team.jerseys.map((j) => ({
        squad: j.squad,
        label: j.label,
        colorHex: j.colorHex,
      })),
      inviteCode: team.inviteCode,
    };
  }

  /**
   * `regular` 변경은 스케줄러가 다음 실행 때부터 반영한다 — 이미 투표가 달린 매치는
   * 건드리지 않는다(API.md 4장). 여기서 과거 매치를 소급 수정하지 않는다.
   */
  async updateTeam(teamId: string, input: UpdateTeamInput) {
    await this.prisma.team.update({
      where: { id: teamId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.lateGraceMinutes !== undefined
          ? { lateGraceMinutes: input.lateGraceMinutes }
          : {}),
        ...(input.monthlyDuesAmount !== undefined
          ? { monthlyDuesAmount: input.monthlyDuesAmount }
          : {}),
        ...(input.regular !== undefined
          ? {
              regularWeekday: input.regular.weekday,
              regularTime: input.regular.time,
              regularVenueName: input.regular.venueName,
              regularVenueAddr: input.regular.venueAddress,
            }
          : {}),
      },
    });
    return this.getMyTeam(teamId);
  }

  async regenerateInviteCode(teamId: string): Promise<{ inviteCode: string }> {
    const inviteCode = generateInviteCode();
    await this.prisma.team.update({
      where: { id: teamId },
      data: { inviteCode },
    });
    return { inviteCode };
  }

  async updateJerseys(teamId: string, input: UpdateJerseysInput) {
    await this.prisma.$transaction(
      input.jerseys.map((j) =>
        this.prisma.squadJersey.update({
          where: { teamId_squad: { teamId, squad: j.squad } },
          data: { label: j.label, colorHex: j.colorHex },
        }),
      ),
    );
    const jerseys = await this.prisma.squadJersey.findMany({
      where: { teamId },
      orderBy: { squad: 'asc' },
    });
    return {
      jerseys: jerseys.map((j) => ({
        squad: j.squad,
        label: j.label,
        colorHex: j.colorHex,
      })),
    };
  }

  /**
   * 멤버 목록 + 최근 전력 지표. `recent`는 PlayerStatsRepository의 배치 집계 2쿼리를 그대로
   * 재사용한다 — 여기서 N+1을 만들면 나중에 팀 분할(C-1)에서도 같은 실수가 반복된다(B-4).
   */
  async listMembers(teamId: string) {
    const members = await this.prisma.user.findMany({
      where: { teamId },
      select: {
        id: true,
        name: true,
        role: true,
        rating: true,
        position: true,
        duesOverrideAmount: true,
      },
      orderBy: { joinedAt: 'asc' },
    });
    const userIds = members.map((m) => m.id);

    const [statsMap, momCounts] = await Promise.all([
      this.playerStats.loadStats(teamId, userIds, STATS_WINDOW_MATCHES),
      this.prisma.momAward.groupBy({
        by: ['userId'],
        where: { teamId, userId: { in: userIds } },
        _count: { _all: true },
      }),
    ]);
    const momCountByUser = new Map(
      momCounts.map((row) => [row.userId, row._count._all]),
    );

    return {
      members: members.map((m) => {
        const stat = statsMap.get(m.id) ?? {
          wins: 0,
          games: 0,
          attended: 0,
          opportunities: 0,
        };
        const winRate =
          stat.games > 0 ? Math.round((stat.wins / stat.games) * 100) / 100 : 0;
        const attendanceRate =
          stat.opportunities > 0
            ? Math.round((stat.attended / stat.opportunities) * 100) / 100
            : 0;
        return {
          id: m.id,
          name: m.name,
          role: m.role,
          rating: m.rating,
          position: m.position,
          duesOverrideAmount: m.duesOverrideAmount,
          recent: { attendanceRate, winRate, games: stat.games },
          momCount: momCountByUser.get(m.id) ?? 0,
        };
      }),
    };
  }

  async updateMember(
    teamId: string,
    targetUserId: string,
    actor: { userId: string },
    input: UpdateMemberInput,
  ) {
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, teamId },
    });
    if (!target) {
      throw new AppException(404, 'NOT_FOUND', '해당 멤버를 찾을 수 없습니다.');
    }

    // 본인이 마지막 ADMIN이면서 스스로 MEMBER로 내리려는 요청은 차단한다(API.md 4장)
    if (
      input.role === 'MEMBER' &&
      target.id === actor.userId &&
      target.role === 'ADMIN'
    ) {
      const adminCount = await this.prisma.user.count({
        where: { teamId, role: 'ADMIN' },
      });
      if (adminCount <= 1) {
        throw new AppException(
          422,
          'LAST_ADMIN',
          '마지막 관리자는 권한을 내릴 수 없습니다.',
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: target.id },
      data: {
        ...(input.rating !== undefined ? { rating: input.rating } : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        // null이면 예외 해제(팀 기본액 적용으로 복귀) — undefined와 구분해야 하므로 별도 분기
        ...(input.duesOverrideAmount !== undefined
          ? { duesOverrideAmount: input.duesOverrideAmount }
          : {}),
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      role: updated.role,
      rating: updated.rating,
      position: updated.position,
      duesOverrideAmount: updated.duesOverrideAmount,
    };
  }
}
