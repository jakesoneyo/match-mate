/**
 * ⭐ 대진 오프닝 추첨 · 결과 입력/정정 · 득점/도움 태리(API.md 8장 · PLAN C-2 · SPEC F3-6·F3-7).
 * 대진 자체는 `generateSchedule()`(순수 함수, 결과 로그의 "투영")로만 계산한다 — 이 서비스는
 * 저장·정정 대조·emit만 담당한다.
 */
import { Injectable } from '@nestjs/common';
import {
  decideOutcome,
  generateSchedule,
  mulberry32,
  seededShuffle,
} from '@match-mate/shared';
import type {
  BracketDrawInput,
  CreateGameGoalInput,
  GameResultInput,
  Squad,
} from '@match-mate/shared';
import type { PlayedGame } from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { MatchGateway } from '../realtime/match.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client.js';
import { buildBracketSnapshot } from '../matches/bracket-view.util';

const ALL_SQUADS: Squad[] = ['A', 'B', 'C'];

type TxClient = Prisma.TransactionClient;

interface BracketGameRow {
  id: string;
  matchId: string;
  squadHome: Squad;
  squadAway: Squad;
}

@Injectable()
export class BracketService {
  constructor(
    private readonly prisma: PrismaService,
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

  private squadCountOf(match: { squadCount: number | null }): 2 | 3 {
    return match.squadCount === 2 ? 2 : 3;
  }

  private async loadSnapshot(matchId: string, squadCount: number | null) {
    const games = await this.prisma.bracketGame.findMany({
      where: { matchId },
      orderBy: { gameNo: 'asc' },
    });
    return buildBracketSnapshot(games, squadCount);
  }

  async getBracket(teamId: string, matchId: string) {
    const match = await this.findOwnedMatch(teamId, matchId);
    return this.loadSnapshot(matchId, match.squadCount);
  }

  /**
   * 오프닝 추첨 — 이 프로젝트에서 무작위가 개입하는 유일한 지점(3팀 모드의 첫 페어).
   * 팀 분할이 없으면 422, 이미 진행 중(스코어가 하나라도 있음)이면 409.
   */
  async draw(teamId: string, matchId: string, input: BracketDrawInput) {
    const match = await this.findOwnedMatch(teamId, matchId);
    if (!match.squadCount) {
      throw new AppException(
        422,
        'NO_TEAM_SPLIT',
        '먼저 팀을 나눠야 대진을 만들 수 있습니다.',
      );
    }
    const existing = await this.prisma.bracketGame.findMany({
      where: { matchId },
    });
    if (existing.some((g) => g.homeScore != null)) {
      throw new AppException(
        409,
        'BRACKET_IN_PROGRESS',
        '이미 진행 중인 대진이 있어 재추첨할 수 없습니다.',
      );
    }

    const seed = input.seed ?? Date.now();
    const squadCount = this.squadCountOf(match);
    let openingPair: [Squad, Squad] | undefined;
    if (squadCount === 3) {
      const shuffled = seededShuffle(ALL_SQUADS, mulberry32(seed));
      openingPair = [shuffled[0], shuffled[1]];
    }
    const projection = generateSchedule([], { squadCount, openingPair });

    await this.prisma.$transaction(async (tx) => {
      // 재추첨(스코어 없는 이전 시도)이 남아 있을 수 있으므로 비우고 다시 만든다
      await tx.bracketGame.deleteMany({ where: { matchId } });
      await tx.bracketGame.create({
        data: {
          matchId,
          gameNo: projection.nextGame.gameNo,
          squadHome: projection.nextGame.home,
          squadAway: projection.nextGame.away,
        },
      });
      await tx.match.update({
        where: { id: matchId },
        data: { bracketSeed: BigInt(seed) },
      });
    });

    const snapshot = await this.loadSnapshot(matchId, match.squadCount);
    return { bracketSeed: seed, ...snapshot };
  }

  /**
   * 결과 저장 → 재계산 → 이후 행 대조를 한 트랜잭션으로 처리한다(F3-6, DATA-MODEL 5-3).
   *
   * `gameNo`가 아직 스코어가 없던 "다음 경기"면 이건 그냥 최초 입력이고, 이미 스코어가
   * 있던 과거 경기면 이건 "정정"이다 — 두 경우 모두 같은 알고리즘으로 처리된다: 정정 후
   * 결과 로그를 `generateSchedule()`에 다시 태워 이후 대진을 한 경기씩 재투영하고,
   * 기존 행과 비교한다.
   *   - 아직 스코어가 없는 행 → 삭제 후 새 프로젝션으로 교체(잃을 데이터가 없다)
   *   - 스코어가 있는데 조합이 달라졌다 → 행·스코어는 그대로 두고 `needsReview=true`만 세팅
   *   - 스코어가 있고 조합도 그대로다 → 손대지 않는다
   * 실제로 뛴 조합·스코어(설령 needsReview가 서더라도)를 그대로 다음 재투영의 입력으로
   * 계속 사용한다 — 서버가 임의로 "있었어야 할" 경기를 지어내지 않는다.
   */
  async submitResult(
    teamId: string,
    matchId: string,
    gameNo: number,
    input: GameResultInput,
  ) {
    const match = await this.findOwnedMatch(teamId, matchId);
    const squadCount = this.squadCountOf(match);

    await this.prisma.$transaction(async (tx) => {
      const target = await tx.bracketGame.findFirst({
        where: { matchId, gameNo },
      });
      if (!target) {
        throw new AppException(
          404,
          'NOT_FOUND',
          '해당 경기를 찾을 수 없습니다.',
        );
      }
      await this.applyScoreAndReproject(
        tx,
        match.status,
        target,
        squadCount,
        gameNo,
        input,
      );
    });

    const snapshot = await this.loadSnapshot(matchId, match.squadCount);
    this.gateway.emitBracketUpdated({ matchId, ...snapshot });
    return snapshot;
  }

  /**
   * F3-7 — "+1 골" 태리. 골 행을 하나 추가하고, 그 게임의 GameGoal을 squad별로
   * COUNT해 새 스코어를 만든 뒤 `applyScoreAndReproject()`(직접입력과 완전히 같은
   * 파이프라인)에 그대로 태운다 — 태리든 직접입력이든 "확정 스코어가 바뀌었다"는
   * 사실 이후의 처리는 구분할 이유가 없다.
   */
  async addGoal(
    teamId: string,
    matchId: string,
    gameNo: number,
    input: CreateGameGoalInput,
  ) {
    const match = await this.findOwnedMatch(teamId, matchId);
    const squadCount = this.squadCountOf(match);

    await this.prisma.$transaction(async (tx) => {
      const target = await tx.bracketGame.findFirst({
        where: { matchId, gameNo },
      });
      if (!target) {
        throw new AppException(
          404,
          'NOT_FOUND',
          '해당 경기를 찾을 수 없습니다.',
        );
      }
      if (
        input.squad !== target.squadHome &&
        input.squad !== target.squadAway
      ) {
        throw new AppException(
          400,
          'INVALID_SQUAD',
          '이 경기에 참가하지 않는 팀입니다.',
        );
      }

      await this.assertParticipant(
        tx,
        matchId,
        input.scorerType,
        input.scorerId,
      );
      if (input.assistType && input.assistId) {
        await this.assertParticipant(
          tx,
          matchId,
          input.assistType,
          input.assistId,
        );
      }

      await tx.gameGoal.create({
        data: {
          gameId: target.id,
          squad: input.squad,
          scorerUserId: input.scorerType === 'USER' ? input.scorerId : null,
          scorerGuestId: input.scorerType === 'GUEST' ? input.scorerId : null,
          assistUserId: input.assistType === 'USER' ? input.assistId : null,
          assistGuestId: input.assistType === 'GUEST' ? input.assistId : null,
        },
      });

      const score = await this.recountScore(tx, target);
      await this.applyScoreAndReproject(
        tx,
        match.status,
        target,
        squadCount,
        gameNo,
        score,
      );
    });

    const snapshot = await this.loadSnapshot(matchId, match.squadCount);
    this.gateway.emitBracketUpdated({ matchId, ...snapshot });
    return snapshot;
  }

  /**
   * F3-7 되돌리기 — 잘못 누른 골(대개 방금 넣은 마지막 골)을 취소한다. 골 삭제 후 같은
   * 게임을 다시 COUNT해 스코어를 낮추고, 골 추가와 동일한 재투영 파이프라인을 탄다.
   */
  async deleteGoal(
    teamId: string,
    matchId: string,
    gameNo: number,
    goalId: string,
  ) {
    const match = await this.findOwnedMatch(teamId, matchId);
    const squadCount = this.squadCountOf(match);

    await this.prisma.$transaction(async (tx) => {
      const target = await tx.bracketGame.findFirst({
        where: { matchId, gameNo },
      });
      if (!target) {
        throw new AppException(
          404,
          'NOT_FOUND',
          '해당 경기를 찾을 수 없습니다.',
        );
      }
      const goal = await tx.gameGoal.findFirst({
        where: { id: goalId, gameId: target.id },
      });
      if (!goal) {
        throw new AppException(
          404,
          'NOT_FOUND',
          '해당 골 기록을 찾을 수 없습니다.',
        );
      }
      await tx.gameGoal.delete({ where: { id: goalId } });

      const score = await this.recountScore(tx, target);
      await this.applyScoreAndReproject(
        tx,
        match.status,
        target,
        squadCount,
        gameNo,
        score,
      );
    });

    const snapshot = await this.loadSnapshot(matchId, match.squadCount);
    this.gateway.emitBracketUpdated({ matchId, ...snapshot });
    return snapshot;
  }

  /** 이 게임의 골 목록(득점자·도움자 이름 포함) — 새로고침 후에도 태리 UI를 복원하는 데 쓴다 */
  async listGoals(teamId: string, matchId: string, gameNo: number) {
    await this.findOwnedMatch(teamId, matchId);
    const target = await this.prisma.bracketGame.findFirst({
      where: { matchId, gameNo },
    });
    if (!target) {
      throw new AppException(404, 'NOT_FOUND', '해당 경기를 찾을 수 없습니다.');
    }

    const goals = await this.prisma.gameGoal.findMany({
      where: { gameId: target.id },
      orderBy: { createdAt: 'asc' },
    });
    if (goals.length === 0) return { items: [] };

    const userIds = [
      ...new Set(
        goals
          .flatMap((g) => [g.scorerUserId, g.assistUserId])
          .filter((id): id is string => id != null),
      ),
    ];
    const guestIds = [
      ...new Set(
        goals
          .flatMap((g) => [g.scorerGuestId, g.assistGuestId])
          .filter((id): id is string => id != null),
      ),
    ];
    const [users, guests] = await Promise.all([
      userIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      guestIds.length
        ? this.prisma.matchGuest.findMany({
            where: { id: { in: guestIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);
    const nameById = new Map([...users, ...guests].map((p) => [p.id, p.name]));

    return {
      items: goals.map((g) => {
        const scorerId = (g.scorerUserId ?? g.scorerGuestId) as string;
        const assistId = g.assistUserId ?? g.assistGuestId ?? null;
        return {
          id: g.id,
          squad: g.squad,
          scorer: {
            kind: g.scorerUserId ? ('USER' as const) : ('GUEST' as const),
            id: scorerId,
            name: nameById.get(scorerId) ?? '',
          },
          assist: assistId
            ? {
                kind: g.assistUserId ? ('USER' as const) : ('GUEST' as const),
                id: assistId,
                name: nameById.get(assistId) ?? '',
              }
            : null,
          createdAt: g.createdAt.toISOString(),
        };
      }),
    };
  }

  /** 이 게임의 GameGoal을 squad별로 COUNT해 새 home/awayScore를 만든다(F3-7 스코어의 진실 공급원) */
  private async recountScore(
    tx: TxClient,
    target: BracketGameRow,
  ): Promise<GameResultInput> {
    const counts = await tx.gameGoal.groupBy({
      by: ['squad'],
      where: { gameId: target.id },
      _count: { _all: true },
    });
    const bySquad = new Map(counts.map((c) => [c.squad, c._count._all]));
    return {
      homeScore: bySquad.get(target.squadHome) ?? 0,
      awayScore: bySquad.get(target.squadAway) ?? 0,
    };
  }

  /** 득점/도움 대상이 실제로 이 매치에 배정된 선수(회원 또는 게스트)인지 확인한다(팀 격리 연장) */
  private async assertParticipant(
    tx: TxClient,
    matchId: string,
    kind: 'USER' | 'GUEST',
    id: string,
  ) {
    const where =
      kind === 'USER' ? { matchId, userId: id } : { matchId, guestId: id };
    const exists = await tx.teamAssignment.findFirst({
      where,
      select: { id: true },
    });
    if (!exists) {
      throw new AppException(
        422,
        'NOT_PARTICIPANT',
        '이 매치에 배정된 선수만 득점/도움으로 기록할 수 있습니다.',
      );
    }
  }

  /**
   * (a) 스코어 반영 — `submitResult`(직접입력)와 `addGoal`/`deleteGoal`(태리)이 공유한다.
   * (b) 이후 대진 재투영/정정 대조 — F3-6 원본 로직 그대로(정정 알고리즘 자체는 건드리지 않는다).
   *   - 아직 스코어가 없는 행 → 삭제 후 새 프로젝션으로 교체(잃을 데이터가 없다)
   *   - 스코어가 있는데 조합이 달라졌다 → 행·스코어는 그대로 두고 `needsReview=true`만 세팅
   *   - 스코어가 있고 조합도 그대로다 → 손대지 않는다
   */
  private async applyScoreAndReproject(
    tx: TxClient,
    matchStatus: string,
    target: BracketGameRow,
    squadCount: 2 | 3,
    gameNo: number,
    input: GameResultInput,
  ) {
    const matchId = target.matchId;

    const outcome = decideOutcome({
      squadHome: target.squadHome,
      squadAway: target.squadAway,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
    });
    await tx.bracketGame.update({
      where: { id: target.id },
      data: {
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        winnerSquad: outcome.winnerSquad,
        playedAt: new Date(),
        // 지금 이 행을 직접 재확정하는 행위이므로, 과거에 이 행이 review 대상이었더라도 해제한다
        needsReview: false,
      },
    });

    const allGames = await tx.bracketGame.findMany({
      where: { matchId },
      orderBy: { gameNo: 'asc' },
    });

    let openingPair: [Squad, Squad] | undefined;
    if (squadCount === 3) {
      const game1 = allGames.find((g) => g.gameNo === 1);
      if (game1) {
        openingPair = [game1.squadHome, game1.squadAway];
      }
    }

    // 확정 결과 로그(1..gameNo) — gameNo 자리는 방금 저장한 새 스코어로 채운다
    const confirmed: PlayedGame[] = [];
    for (const g of allGames) {
      if (g.gameNo > gameNo) continue;
      if (g.gameNo === gameNo) {
        confirmed.push({
          gameNo,
          squadHome: target.squadHome,
          squadAway: target.squadAway,
          homeScore: input.homeScore,
          awayScore: input.awayScore,
        });
      } else if (g.homeScore != null && g.awayScore != null) {
        confirmed.push({
          gameNo: g.gameNo,
          squadHome: g.squadHome,
          squadAway: g.squadAway,
          homeScore: g.homeScore,
          awayScore: g.awayScore,
        });
      }
    }

    const rowsAfter = allGames.filter((g) => g.gameNo > gameNo);
    // 정상 상태에서는 gameNo보다 뒤에 있는 행 하나하나가 한 번씩만 검토되고, 끝에
    // 미진행 프런티어 하나를 새로 만드는 게 최악의 경우다 — 그 이상 반복할 이유가 없다.
    const maxIterations = rowsAfter.length + 1;
    let cursor = gameNo + 1;

    for (let i = 0; i < maxIterations; i++) {
      const projection = generateSchedule(confirmed, {
        squadCount,
        openingPair,
      });
      const projected = projection.nextGame; // gameNo === cursor
      const existingRow = rowsAfter.find((g) => g.gameNo === cursor);

      if (
        !existingRow ||
        existingRow.homeScore == null ||
        existingRow.awayScore == null
      ) {
        // 아직 스코어가 없던 행(또는 없던 자리) — 삭제하고, 매치가 아직 진행 중(SCHEDULED/LIVE)
        // 일 때만 새 프런티어로 교체한다. 관리자가 이미 FINISHED/CANCELED로 닫은 매치라면
        // 과거 스코어를 정정하더라도 새로운 "다음 경기"를 지어내지 않는다 — 로테이션은
        // 그날 매치가 열려 있는 동안만 이어진다.
        if (existingRow) {
          await tx.bracketGame.delete({ where: { id: existingRow.id } });
        }
        if (matchStatus === 'SCHEDULED' || matchStatus === 'LIVE') {
          await tx.bracketGame.create({
            data: {
              matchId,
              gameNo: cursor,
              squadHome: projected.home,
              squadAway: projected.away,
            },
          });
        }
        break;
      }

      const comboMatches =
        existingRow.squadHome === projected.home &&
        existingRow.squadAway === projected.away;
      if (!comboMatches) {
        await tx.bracketGame.update({
          where: { id: existingRow.id },
          data: { needsReview: true },
        });
      }
      // 조합이 같든 다르든, 실제로 기록된 결과를 그대로 다음 재투영의 입력으로 넘긴다.
      confirmed.push({
        gameNo: cursor,
        squadHome: existingRow.squadHome,
        squadAway: existingRow.squadAway,
        homeScore: existingRow.homeScore,
        awayScore: existingRow.awayScore,
      });
      cursor++;
    }
  }
}
