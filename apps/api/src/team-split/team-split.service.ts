/**
 * ⭐ 밸런스 팀 자동 분할 실행 + 수동 스왑(API.md 7장 · PLAN C-1).
 * 계산은 전부 `@match-mate/shared`의 순수 함수(calcPlayerPower/decideTeamCount/splitTeams)가
 * 하고, 이 서비스는 참가자 수집 → 배치 통계 로드 → 저장(지우고 다시 쓰기) → emit만 한다.
 * 계산식이 서비스에 한 줄이라도 생기면 packages/shared로 되돌린다(PLAN C-1 규약).
 */
import { Injectable } from '@nestjs/common';
import {
  MIN_PLAYERS,
  STATS_WINDOW_MATCHES,
  calcPlayerPower,
  decideTeamCount,
  splitTeams,
} from '@match-mate/shared';
import type {
  SplitPlayer,
  TeamSplitRequestInput,
  TeamSplitSwapInput,
} from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { MatchGateway } from '../realtime/match.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { PlayerStatsRepository } from '../stats/player-stats.repository';
import { buildTeamSplitSnapshot } from '../matches/team-split-view.util';

const ZERO_STAT = { wins: 0, games: 0, attended: 0, opportunities: 0 };

@Injectable()
export class TeamSplitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: MatchGateway,
    private readonly playerStats: PlayerStatsRepository,
  ) {}

  private async findOwnedMatch(teamId: string, matchId: string) {
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, teamId },
    });
    if (!match)
      throw new AppException(404, 'NOT_FOUND', '매치를 찾을 수 없습니다.');
    if (match.status !== 'SCHEDULED' && match.status !== 'LIVE') {
      throw new AppException(
        400,
        'INVALID_STATE',
        '지금은 팀을 나눌 수 없는 매치 상태입니다.',
      );
    }
    return match;
  }

  /**
   * 참석 확정 인원(GOING 투표자 + 게스트, 제외 목록 반영)을 모아 밸런스 분할을 실행하고
   * 기존 배정을 전량 대체한다(DATA-MODEL 5-3 "지우고 다시 쓴다").
   */
  async split(teamId: string, matchId: string, input: TeamSplitRequestInput) {
    await this.findOwnedMatch(teamId, matchId);

    const [votes, guests, jerseys] = await Promise.all([
      this.prisma.attendanceVote.findMany({
        where: {
          matchId,
          status: 'GOING',
          userId: { notIn: input.excludeUserIds },
        },
        include: {
          user: {
            select: { id: true, name: true, rating: true, position: true },
          },
        },
      }),
      this.prisma.matchGuest.findMany({
        where: { matchId, id: { notIn: input.excludeGuestIds } },
      }),
      this.prisma.squadJersey.findMany({ where: { teamId } }),
    ]);

    const n = votes.length + guests.length;
    const decision = decideTeamCount(n);
    if (!decision.ok) {
      throw new AppException(
        422,
        'NOT_ENOUGH_PLAYERS',
        `확정 인원이 부족합니다(현재 ${n}명, 최소 ${MIN_PLAYERS}명 필요).`,
      );
    }
    const teamCount =
      input.teamCount === 'auto' ? decision.teamCount : input.teamCount;

    const userIds = votes.map((v) => v.user.id);
    const statsMap = await this.playerStats.loadStats(
      teamId,
      userIds,
      STATS_WINDOW_MATCHES,
    );

    // 게스트는 이력이 없어 축소추정이 항상 중앙값 근처(0경기/0출석)로 수렴한다(F2-6)
    const players: SplitPlayer[] = [
      ...votes.map((v) => ({
        id: v.user.id,
        kind: 'USER' as const,
        name: v.user.name,
        rating: v.user.rating,
        position: v.user.position,
        power: calcPlayerPower({
          rating: v.user.rating,
          ...(statsMap.get(v.user.id) ?? ZERO_STAT),
        }),
      })),
      ...guests.map((g) => ({
        id: g.id,
        kind: 'GUEST' as const,
        name: g.name,
        rating: g.rating,
        position: g.position,
        power: calcPlayerPower({ rating: g.rating, ...ZERO_STAT }),
      })),
    ];

    const seed = input.seed ?? Date.now();
    const result = splitTeams(players, { teamCount, seed });
    const jerseyBySquad = new Map(jerseys.map((j) => [j.squad, j]));

    const teamsVersion = await this.prisma.$transaction(async (tx) => {
      await tx.teamAssignment.deleteMany({ where: { matchId } });
      const rows = result.squads.flatMap((squad) =>
        squad.members.map((m) => ({
          matchId,
          userId: m.kind === 'USER' ? m.id : null,
          guestId: m.kind === 'GUEST' ? m.id : null,
          squad: squad.squad,
          jerseyColorHex: jerseyBySquad.get(squad.squad)?.colorHex ?? '#000000',
          powerSnapshot: m.power,
        })),
      );
      await tx.teamAssignment.createMany({ data: rows });
      const updated = await tx.match.update({
        where: { id: matchId },
        data: {
          teamsVersion: { increment: 1 },
          splitSeed: BigInt(seed),
          squadCount: teamCount,
        },
        select: { teamsVersion: true },
      });
      return updated.teamsVersion;
    });

    const squadsPayload = result.squads.map((squad) => ({
      squad: squad.squad,
      jersey: {
        label: jerseyBySquad.get(squad.squad)?.label ?? squad.squad,
        colorHex: jerseyBySquad.get(squad.squad)?.colorHex ?? '',
      },
      meanPower: squad.meanPower,
      needsTemporaryKeeper: squad.needsTemporaryKeeper,
      members: squad.members,
    }));

    this.gateway.emitTeamsAssigned({
      matchId,
      teamsVersion,
      metrics: result.metrics,
      squads: squadsPayload,
    });

    return {
      teamsVersion,
      seed,
      metrics: result.metrics,
      squads: squadsPayload,
    };
  }

  /**
   * 두 대상(USER/GUEST)의 스쿼드를 맞바꾼다. 1:1 스왑이라 인원 불변식은 자동으로 유지되고,
   * 계산 없이 저장된 배정만 갱신한 뒤 지표는 `buildTeamSplitSnapshot`으로 재조립한다.
   */
  async swap(teamId: string, matchId: string, input: TeamSplitSwapInput) {
    await this.findOwnedMatch(teamId, matchId);

    const findAssignment = async (target: TeamSplitSwapInput['a']) => {
      const where =
        target.kind === 'USER'
          ? { matchId, userId: target.id }
          : { matchId, guestId: target.id };
      const row = await this.prisma.teamAssignment.findFirst({ where });
      if (!row)
        throw new AppException(404, 'NOT_FOUND', '배정을 찾을 수 없습니다.');
      return row;
    };

    const [a, b] = await Promise.all([
      findAssignment(input.a),
      findAssignment(input.b),
    ]);
    if (a.id === b.id) {
      throw new AppException(
        400,
        'INVALID_STATE',
        '같은 대상끼리는 교환할 수 없습니다.',
      );
    }

    const jerseys = await this.prisma.squadJersey.findMany({
      where: { teamId },
    });
    const jerseyBySquad = new Map(jerseys.map((j) => [j.squad, j]));

    await this.prisma.$transaction([
      this.prisma.teamAssignment.update({
        where: { id: a.id },
        data: {
          squad: b.squad,
          jerseyColorHex:
            jerseyBySquad.get(b.squad)?.colorHex ?? a.jerseyColorHex,
        },
      }),
      this.prisma.teamAssignment.update({
        where: { id: b.id },
        data: {
          squad: a.squad,
          jerseyColorHex:
            jerseyBySquad.get(a.squad)?.colorHex ?? b.jerseyColorHex,
        },
      }),
      this.prisma.match.update({
        where: { id: matchId },
        data: { teamsVersion: { increment: 1 } },
      }),
    ]);

    return this.emitAndReturnSnapshot(teamId, matchId);
  }

  private async emitAndReturnSnapshot(teamId: string, matchId: string) {
    const [match, assignments, votes, guests, jerseys] = await Promise.all([
      this.prisma.match.findFirstOrThrow({
        where: { id: matchId, teamId },
        select: { teamsVersion: true },
      }),
      this.prisma.teamAssignment.findMany({ where: { matchId } }),
      this.prisma.attendanceVote.findMany({
        where: { matchId },
        include: {
          user: {
            select: { id: true, name: true, position: true, rating: true },
          },
        },
      }),
      this.prisma.matchGuest.findMany({ where: { matchId } }),
      this.prisma.squadJersey.findMany({ where: { teamId } }),
    ]);

    const userBrief = new Map(votes.map((v) => [v.user.id, v.user]));
    const guestBrief = new Map(guests.map((g) => [g.id, g]));
    const snapshot = buildTeamSplitSnapshot(
      assignments,
      userBrief,
      guestBrief,
      jerseys,
      match.teamsVersion,
    );

    // swap은 기존 배정을 전제로만 호출되므로(findAssignment가 먼저 404를 던진다) 이 시점엔
    // 배정 행이 이미 존재함이 보장된다 — snapshot이 null이면 호출부 불변식이 깨진 것이다.
    if (!snapshot) {
      throw new AppException(404, 'NOT_FOUND', '팀 배정을 찾을 수 없습니다.');
    }

    this.gateway.emitTeamsAssigned({
      matchId,
      teamsVersion: match.teamsVersion,
      metrics: snapshot.metrics,
      squads: snapshot.squads,
    });

    return {
      teamsVersion: match.teamsVersion,
      metrics: snapshot.metrics,
      squads: snapshot.squads,
    };
  }
}
