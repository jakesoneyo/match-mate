/**
 * 저장된 `BracketGame` 행들로부터 board/bracket 응답 공통 형태(경기 목록·다음 경기·순위표)를
 * 조립하는 순수 함수. `BoardService`(GET board)와 `BracketService`(GET/POST 대진)가
 * 동일한 조립 로직을 공유한다.
 */
import { calcStandings } from '@match-mate/shared';
import type { GameWinner, Squad } from '@match-mate/shared';

export interface BracketGameRow {
  gameNo: number;
  squadHome: string;
  squadAway: string;
  homeScore: number | null;
  awayScore: number | null;
  winnerSquad: string | null;
  needsReview: boolean;
}

export function buildBracketSnapshot(
  games: readonly BracketGameRow[],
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
      home: g.squadHome as Squad,
      away: g.squadAway as Squad,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      winner: g.winnerSquad as GameWinner | null,
      needsReview: g.needsReview,
    })),
    nextGame: nextGame
      ? {
          gameNo: nextGame.gameNo,
          home: nextGame.squadHome as Squad,
          away: nextGame.squadAway as Squad,
        }
      : null,
    standings,
  };
}
