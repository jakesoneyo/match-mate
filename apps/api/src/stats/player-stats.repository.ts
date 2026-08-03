/**
 * 승률·출석률 배치 집계 — N+1 킬러(DATA-MODEL 6-2 · ARCHITECTURE 4-5).
 * 선수 1명당 쿼리 2회(승률·출석률)로 짜면 18명에 36쿼리가 나간다. 여기서는 팀 전체를
 * **쿼리 2개**로 한 번에 가져와 `Map<userId, PlayerStat>`으로 돌려준다.
 * 알고리즘(`calcPlayerPower`)은 이 Map만 받고 SQL을 전혀 모른다 — 계산과 배치의 경계.
 */
import { Injectable } from '@nestjs/common';
import { STATS_WINDOW_MATCHES } from '@match-mate/shared';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client.js';

export interface PlayerStat {
  wins: number;
  games: number;
  attended: number;
  opportunities: number;
}

interface WinRow {
  userId: string;
  wins: bigint | number;
  games: bigint | number;
}

interface AttendanceRow {
  userId: string;
  attended: bigint | number;
  opportunities: bigint | number;
}

export interface AttendanceRankingRow {
  userId: string;
  attended: number;
  opportunities: number;
  lateCount: number;
}

interface AttendanceRankingRawRow {
  userId: string;
  attended: bigint | number;
  opportunities: bigint | number;
  lateCount: bigint | number;
}

@Injectable()
export class PlayerStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * @param teamId 팀 격리 — 다른 팀의 매치/배정은 window 계산에 절대 섞이지 않는다
   * @param userIds 대상 유저(최대 18명 수준). 빈 배열이면 즉시 빈 Map을 돌려준다
   * @param windowMatches 최근 N경기(기본 STATS_WINDOW_MATCHES)만 집계 대상으로 삼는다
   */
  async loadStats(
    teamId: string,
    userIds: readonly string[],
    windowMatches: number = STATS_WINDOW_MATCHES,
  ): Promise<Map<string, PlayerStat>> {
    const result = new Map<string, PlayerStat>();
    for (const id of userIds) {
      result.set(id, { wins: 0, games: 0, attended: 0, opportunities: 0 });
    }
    if (userIds.length === 0) return result;

    // (a) 최근 N경기 승률 — 배정된 스쿼드가 그 매치에서 이겼는지로 계산
    const winRows = await this.prisma.$queryRaw<WinRow[]>`
      WITH recent AS (
        SELECT id FROM matches
         WHERE "teamId" = ${teamId} AND status = 'FINISHED'
         ORDER BY "kickoffAt" DESC LIMIT ${windowMatches}
      )
      SELECT ta."userId" AS "userId",
             count(*) FILTER (WHERE bg."winnerSquad"::text = ta.squad::text) AS wins,
             count(*) AS games
        FROM team_assignments ta
        JOIN recent r ON r.id = ta."matchId"
        JOIN bracket_games bg ON bg."matchId" = ta."matchId"
                              AND (bg."squadHome" = ta.squad OR bg."squadAway" = ta.squad)
                              AND bg."winnerSquad" IS NOT NULL
       WHERE ta."userId" IN (${Prisma.join(userIds)})
       GROUP BY ta."userId";
    `;

    // (b) 출석률 — 같은 윈도우의 매치 수 대비 체크인 수
    const attendanceRows = await this.prisma.$queryRaw<AttendanceRow[]>`
      WITH recent AS (
        SELECT id FROM matches
         WHERE "teamId" = ${teamId} AND status = 'FINISHED'
         ORDER BY "kickoffAt" DESC LIMIT ${windowMatches}
      )
      SELECT u.id AS "userId",
             count(ac.id) AS attended,
             (SELECT count(*) FROM recent) AS opportunities
        FROM users u
        LEFT JOIN attendance_checks ac
               ON ac."userId" = u.id AND ac."matchId" IN (SELECT id FROM recent)
       WHERE u.id IN (${Prisma.join(userIds)})
       GROUP BY u.id;
    `;

    for (const row of winRows) {
      const stat = result.get(row.userId);
      if (!stat) continue;
      stat.wins = Number(row.wins);
      stat.games = Number(row.games);
    }
    for (const row of attendanceRows) {
      const stat = result.get(row.userId);
      if (!stat) continue;
      stat.attended = Number(row.attended);
      stat.opportunities = Number(row.opportunities);
    }

    return result;
  }

  /**
   * `GET /rankings/attendance` 전용 — DATA-MODEL 6-2 (b)와 같은 형태이지만 "최근 N경기"가
   * 아니라 임의의 날짜 구간(from~to)으로 집계한다(API.md 10장). 팀 전체 인원을 대상으로
   * 하는 쿼리 1개로 끝난다(N+1 없음).
   */
  async loadAttendanceRanking(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<AttendanceRankingRow[]> {
    const rows = await this.prisma.$queryRaw<AttendanceRankingRawRow[]>`
      WITH ranged AS (
        SELECT id FROM matches
         WHERE "teamId" = ${teamId} AND status = 'FINISHED'
           AND "kickoffAt" >= ${from} AND "kickoffAt" <= ${to}
      )
      SELECT u.id AS "userId",
             count(ac.id) AS attended,
             count(ac.id) FILTER (WHERE ac."isLate") AS "lateCount",
             (SELECT count(*) FROM ranged) AS opportunities
        FROM users u
        LEFT JOIN attendance_checks ac
               ON ac."userId" = u.id AND ac."matchId" IN (SELECT id FROM ranged)
       WHERE u."teamId" = ${teamId}
       GROUP BY u.id;
    `;
    return rows.map((r) => ({
      userId: r.userId,
      attended: Number(r.attended),
      opportunities: Number(r.opportunities),
      lateCount: Number(r.lateCount),
    }));
  }
}
