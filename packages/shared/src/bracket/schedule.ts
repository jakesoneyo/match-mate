/**
 * ⭐ 대진 생성 엔진 — 결과 로그를 대진표로 "투영(project)"하는 순수 함수.
 *
 * 대진표는 저장물이 아니라 결과 로그의 투영이다(ARCHITECTURE 4-4). `generateSchedule()`은
 * 이전 호출 결과를 기억하지 않는다 — 매번 `results` 전체를 받아 처음부터 다시 계산한다.
 * 그래서 "점수 정정"이 특수 케이스가 아니라 기본 동작이 된다: 호출부가 정정된 결과
 * 로그를 다시 넣기만 하면 이후 대진이 전부 새로 계산된다(SC-8).
 */
import { calcStandings, decideOutcome } from "./rules";
import type { PlayedGame, Standing } from "./rules";
import type { GameWinner, Squad } from "../types";

const ALL_SQUADS: Squad[] = ["A", "B", "C"];

function restSquadOf(pair: readonly [Squad, Squad]): Squad {
  const rest = ALL_SQUADS.find((s) => s !== pair[0] && s !== pair[1]);
  if (!rest) {
    throw new Error(
      `restSquadOf: 3팀 라벨(A/B/C) 밖의 조합입니다: ${pair.join(",")}`,
    );
  }
  return rest;
}

export interface NextGame {
  gameNo: number;
  home: Squad;
  away: Squad;
}

export interface ScheduleGame {
  gameNo: number;
  home: Squad;
  away: Squad;
  homeScore: number | null;
  awayScore: number | null;
  winner: GameWinner | null;
}

export interface GenerateScheduleOptions {
  squadCount: 2 | 3;
  /** 사이클 1의 오프닝 페어(오프닝 추첨 결과). squadCount === 3일 때 필수 */
  openingPair?: [Squad, Squad];
}

export interface ScheduleResult {
  /** 이미 치른 경기 전부 + 아직 스코어가 없는 다음 경기 1건 */
  games: ScheduleGame[];
  nextGame: NextGame;
  standings: Standing[];
}

/**
 * 결과 로그로부터 전체 대진표·다음 경기·순위표를 계산한다.
 *
 * 룰북(ARCHITECTURE 4-4): 사이클 1은 `오프닝 → G1패자 vs 나머지 → G1승자 vs 나머지`의
 * 고정 라운드로빈이라 3경기 만에 전원이 2경기·1휴식을 채운다. 사이클 2부터는 직전
 * 순위 1위 vs 2위로 새 사이클을 열고 같은 3경기 패턴을 반복한다 — 무작위는 오프닝
 * 추첨 단 한 번뿐이다.
 *
 * @param results 지금까지 확정된 경기 결과(호출부가 정정 시 잘라내거나 바꿔서 다시 넣는다)
 * @param options squadCount(2|3)와 오프닝 페어
 */
export function generateSchedule(
  results: readonly PlayedGame[],
  options: GenerateScheduleOptions,
): ScheduleResult {
  const { squadCount, openingPair } = options;
  const squads: Squad[] = squadCount === 2 ? ["A", "B"] : ["A", "B", "C"];

  const sortedResults = [...results].sort((a, b) => a.gameNo - b.gameNo);

  const playedGames: ScheduleGame[] = sortedResults.map((g) => {
    const outcome = decideOutcome(g);
    return {
      gameNo: g.gameNo,
      home: g.squadHome,
      away: g.squadAway,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      winner: outcome.winnerSquad,
    };
  });

  const nextGame = decideNextGame(sortedResults, squadCount, openingPair);

  const games: ScheduleGame[] = [
    ...playedGames,
    {
      gameNo: nextGame.gameNo,
      home: nextGame.home,
      away: nextGame.away,
      homeScore: null,
      awayScore: null,
      winner: null,
    },
  ];

  const standings = calcStandings(sortedResults, squads);

  return { games, nextGame, standings };
}

function decideNextGame(
  sortedResults: readonly PlayedGame[],
  squadCount: 2 | 3,
  openingPair: [Squad, Squad] | undefined,
): NextGame {
  const n = sortedResults.length;

  if (squadCount === 2) {
    // 2팀 모드: 대진은 항상 A vs B 반복(F3-7) — 결과와 무관하다
    return { gameNo: n + 1, home: "A", away: "B" };
  }

  if (!openingPair) {
    throw new Error("generateSchedule: 3팀 모드에는 openingPair가 필요합니다.");
  }

  const posInCycle = n % 3;

  if (posInCycle === 0) {
    if (n === 0) {
      return { gameNo: 1, home: openingPair[0], away: openingPair[1] };
    }
    // 새 사이클의 첫 경기 = 직전 순위 1위 vs 2위, 3위는 대기(F3-4)
    const standings = calcStandings(sortedResults, ["A", "B", "C"]);
    return {
      gameNo: n + 1,
      home: standings[0].squad,
      away: standings[1].squad,
    };
  }

  // 이번 사이클의 첫 경기(G1)를 기준으로 나머지 두 경기의 대진을 결정한다
  const cycleStartIdx = n - posInCycle;
  const cycleGame1 = sortedResults[cycleStartIdx];
  const rest = restSquadOf([cycleGame1.squadHome, cycleGame1.squadAway]);
  const outcome = decideOutcome(cycleGame1);

  if (posInCycle === 1) {
    // G2: G1 패자 vs 나머지 스쿼드
    return { gameNo: n + 1, home: outcome.progressLoser, away: rest };
  }
  // G3: G1 승자 vs 나머지 스쿼드
  return { gameNo: n + 1, home: outcome.progressWinner, away: rest };
}
