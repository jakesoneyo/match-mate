/**
 * 매치 CRUD + 상태 전이 + 정기 매치 자동 생성(F1-1). 팀 격리 규약: 팀 스코프 조회는
 * 전부 `findFirst`(+teamId) / `updateMany`(+teamId) — `findUnique({where:{id}})` 금지.
 */
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { TZDate } from '@date-fns/tz';
import { addDays, startOfDay } from 'date-fns';
import type {
  CreateMatchInput,
  MatchStatusInput,
  UpdateMatchInput,
} from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { MatchGateway } from '../realtime/match.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client.js';
import type { listMatchesQuerySchema } from './dto';
import type { z } from 'zod';

type ListMatchesQuery = z.infer<typeof listMatchesQuerySchema>;

/** SPEC F3-6/F1-1과 무관하게, 상태 머신 자체는 이 표가 전부다(API.md 5장) */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  SCHEDULED: ['LIVE', 'CANCELED'],
  LIVE: ['FINISHED', 'CANCELED'],
  FINISHED: [],
  CANCELED: [],
};

const REGULAR_MATCH_WINDOW_DAYS = 14;

@Injectable()
export class MatchesService {
  private readonly logger = new Logger(MatchesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: MatchGateway,
  ) {}

  async list(teamId: string, userId: string, query: ListMatchesQuery) {
    const now = new Date();
    const from = query.from ? new Date(query.from) : addDays(now, -30);
    const to = query.to ? new Date(query.to) : addDays(now, 30);

    const matches = await this.prisma.match.findMany({
      where: {
        teamId,
        kickoffAt: { gte: from, lte: to },
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { kickoffAt: 'asc' },
    });
    const matchIds = matches.map((m) => m.id);
    if (matchIds.length === 0) return { items: [] };

    const [voteGroups, guestGroups, myVotes, totalMembers] = await Promise.all([
      this.prisma.attendanceVote.groupBy({
        by: ['matchId', 'status'],
        where: { matchId: { in: matchIds } },
        _count: { _all: true },
      }),
      this.prisma.matchGuest.groupBy({
        by: ['matchId'],
        where: { matchId: { in: matchIds } },
        _count: { _all: true },
      }),
      this.prisma.attendanceVote.findMany({
        where: { matchId: { in: matchIds }, userId },
        select: { matchId: true, status: true },
      }),
      this.prisma.user.count({ where: { teamId } }),
    ]);

    const votesByMatch = new Map<
      string,
      { going: number; notGoing: number; undecided: number; voted: number }
    >();
    for (const id of matchIds)
      votesByMatch.set(id, { going: 0, notGoing: 0, undecided: 0, voted: 0 });
    for (const g of voteGroups) {
      const bucket = votesByMatch.get(g.matchId);
      if (!bucket) continue;
      bucket.voted += g._count._all;
      if (g.status === 'GOING') bucket.going += g._count._all;
      else if (g.status === 'NOT_GOING') bucket.notGoing += g._count._all;
      else bucket.undecided += g._count._all;
    }
    const guestsByMatch = new Map(
      guestGroups.map((g) => [g.matchId, g._count._all]),
    );
    const myVoteByMatch = new Map(myVotes.map((v) => [v.matchId, v.status]));

    return {
      items: matches.map((m) => {
        const v = votesByMatch.get(m.id)!;
        const guests = guestsByMatch.get(m.id) ?? 0;
        return {
          id: m.id,
          kickoffAt: m.kickoffAt.toISOString(),
          status: m.status,
          venueName: m.venueName,
          counts: {
            going: v.going,
            notGoing: v.notGoing,
            undecided: v.undecided,
            notVoted: Math.max(0, totalMembers - v.voted),
            guests,
            total: totalMembers,
          },
          myVote: myVoteByMatch.get(m.id) ?? null,
          squadCount: m.squadCount,
        };
      }),
    };
  }

  async create(teamId: string, input: CreateMatchInput) {
    try {
      const match = await this.prisma.match.create({
        data: {
          teamId,
          kickoffAt: new Date(input.kickoffAt),
          venueName: input.venueName,
          venueAddress: input.venueAddress,
        },
      });
      return match;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new AppException(
          409,
          'MATCH_ALREADY_EXISTS',
          '같은 시각의 매치가 이미 있습니다.',
        );
      }
      throw e;
    }
  }

  private async findOwnedOrThrow(teamId: string, matchId: string) {
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, teamId },
    });
    if (!match)
      throw new AppException(404, 'NOT_FOUND', '매치를 찾을 수 없습니다.');
    return match;
  }

  async update(teamId: string, matchId: string, input: UpdateMatchInput) {
    await this.findOwnedOrThrow(teamId, matchId);
    const result = await this.prisma.match.updateMany({
      where: { id: matchId, teamId },
      data: {
        ...(input.kickoffAt !== undefined
          ? { kickoffAt: new Date(input.kickoffAt) }
          : {}),
        ...(input.venueName !== undefined
          ? { venueName: input.venueName }
          : {}),
        ...(input.venueAddress !== undefined
          ? { venueAddress: input.venueAddress }
          : {}),
      },
    });
    if (result.count === 0)
      throw new AppException(404, 'NOT_FOUND', '매치를 찾을 수 없습니다.');
    return this.findOwnedOrThrow(teamId, matchId);
  }

  /**
   * `FINISHED` 전이 시 `endedAt`·`momStatus=OPEN`을 함께 설정하고 `mom:progress`를
   * 커밋 이후 브로드캐스트한다(API.md 5장) — MOM 투표가 이 순간 열린다.
   */
  async changeStatus(teamId: string, matchId: string, input: MatchStatusInput) {
    const match = await this.findOwnedOrThrow(teamId, matchId);
    const allowed = ALLOWED_TRANSITIONS[match.status] ?? [];
    if (!allowed.includes(input.status)) {
      throw new AppException(
        400,
        'INVALID_STATE',
        `${match.status} → ${input.status} 전이는 허용되지 않습니다.`,
      );
    }

    const isFinishing = input.status === 'FINISHED';
    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: {
        status: input.status,
        ...(isFinishing ? { endedAt: new Date(), momStatus: 'OPEN' } : {}),
      },
    });

    if (isFinishing) {
      const eligibleCount = await this.prisma.attendanceCheck.count({
        where: { matchId },
      });
      this.gateway.emitMomProgress({ matchId, votedCount: 0, eligibleCount });
    }

    return updated;
  }

  /**
   * 팀의 정기 일정으로 향후 14일치 매치를 미리 만든다(F1-1). `createMany` +
   * `skipDuplicates`와 `UNIQUE(teamId, kickoffAt)`가 이중으로 멱등성을 보장한다(SC-20).
   */
  @Cron('0 9 * * *', { timeZone: 'Asia/Seoul', name: 'ensureRegularMatches' })
  async ensureRegularMatches(): Promise<{ created: number }> {
    const teams = await this.prisma.team.findMany({
      where: { regularWeekday: { not: null }, regularTime: { not: null } },
      select: {
        id: true,
        timezone: true,
        regularWeekday: true,
        regularTime: true,
        regularVenueName: true,
        regularVenueAddr: true,
      },
    });

    const rows: Array<{
      teamId: string;
      kickoffAt: Date;
      venueName: string | null;
      venueAddress: string | null;
    }> = [];

    for (const team of teams) {
      const localToday = startOfDay(new TZDate(new Date(), team.timezone));
      const [hour, minute] = (team.regularTime as string)
        .split(':')
        .map(Number);

      for (let i = 0; i < REGULAR_MATCH_WINDOW_DAYS; i++) {
        const day = addDays(localToday, i);
        if (day.getDay() !== team.regularWeekday) continue;
        const kickoffLocal = new TZDate(
          day.getFullYear(),
          day.getMonth(),
          day.getDate(),
          hour,
          minute,
          0,
          team.timezone,
        );
        rows.push({
          teamId: team.id,
          kickoffAt: new Date(kickoffLocal.getTime()),
          venueName: team.regularVenueName,
          venueAddress: team.regularVenueAddr,
        });
      }
    }

    if (rows.length === 0) return { created: 0 };

    const result = await this.prisma.match.createMany({
      data: rows,
      skipDuplicates: true,
    });
    this.logger.log(
      `ensureRegularMatches: ${result.count}건 생성(중복 스킵 포함 후보 ${rows.length}건)`,
    );
    return { created: result.count };
  }
}
