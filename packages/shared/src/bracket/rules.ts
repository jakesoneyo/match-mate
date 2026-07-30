/**
 * 3팀 로테이션 대진의 룰북: 승패 판정 · 순위 산정 · 무승부 처리.
 * `bracket/schedule.ts`의 `generateSchedule()`이 이 파일의 함수만으로 다음 대진을 결정한다.
 */
import type { GameWinner, Squad } from "../types";

/** 이미 스코어가 확정된 경기 1건 */
export interface PlayedGame {
  gameNo: number;
  squadHome: Squad;
  squadAway: Squad;
  homeScore: number;
  awayScore: number;
}

export interface GameOutcome {
  /** 실제 승패 결과. 무승부면 'DRAW' */
  winnerSquad: GameWinner;
  /** 다음 대진 계산용 "승자". 무승부는 홈이 승자로 취급된다(원정이 패자 규칙의 반대편) */
  progressWinner: Squad;
  /** 다음 대진 계산용 "패자". 무승부 시 원정(away) 스쿼드로 확정한다(F3-5) */
  progressLoser: Squad;
}

/**
 * 경기 하나의 승패를 판정한다.
 *
 * 왜 무승부의 "패자"를 원정으로 고정하는가: 애매함 없이 결정론을 유지하기 위한
 * 임의의 그러나 고정된 규칙이다. 어느 쪽으로 정하든 공정성엔 차이가 없고,
 * 중요한 건 항상 같은 규칙이 적용된다는 것뿐이다(F3-5).
 */
export function decideOutcome(game: {
  squadHome: Squad;
  squadAway: Squad;
  homeScore: number;
  awayScore: number;
}): GameOutcome {
  const { squadHome, squadAway, homeScore, awayScore } = game;

  if (homeScore > awayScore) {
    return {
      winnerSquad: squadHome,
      progressWinner: squadHome,
      progressLoser: squadAway,
    };
  }
  if (awayScore > homeScore) {
    return {
      winnerSquad: squadAway,
      progressWinner: squadAway,
      progressLoser: squadHome,
    };
  }
  return {
    winnerSquad: "DRAW",
    progressWinner: squadHome,
    progressLoser: squadAway,
  };
}

export interface Standing {
  squad: Squad;
  played: number;
  win: number;
  draw: number;
  loss: number;
  gf: number;
  ga: number;
  points: number;
}

/**
 * 순위표를 계산한다. 정렬 기준: 승점(승3·무1·패0) → 득실차 → 다득점 → 라벨(A<B<C).
 * 아직 한 경기도 치르지 않은 스쿼드도 0행으로 포함시켜, 대진 페어링이 항상 전체
 * 스쿼드 집합을 대상으로 계산되게 한다.
 */
export function calcStandings(
  games: readonly {
    squadHome: Squad;
    squadAway: Squad;
    homeScore: number | null;
    awayScore: number | null;
  }[],
  squads: readonly Squad[],
): Standing[] {
  const table = new Map<Squad, Standing>();
  for (const squad of squads) {
    table.set(squad, {
      squad,
      played: 0,
      win: 0,
      draw: 0,
      loss: 0,
      gf: 0,
      ga: 0,
      points: 0,
    });
  }

  for (const g of games) {
    if (g.homeScore == null || g.awayScore == null) continue;
    const home = table.get(g.squadHome);
    const away = table.get(g.squadAway);
    if (!home || !away) continue;

    home.played++;
    away.played++;
    home.gf += g.homeScore;
    home.ga += g.awayScore;
    away.gf += g.awayScore;
    away.ga += g.homeScore;

    if (g.homeScore > g.awayScore) {
      home.win++;
      home.points += 3;
      away.loss++;
    } else if (g.awayScore > g.homeScore) {
      away.win++;
      away.points += 3;
      home.loss++;
    } else {
      home.draw++;
      away.draw++;
      home.points += 1;
      away.points += 1;
    }
  }

  return [...table.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.squad.localeCompare(b.squad);
  });
}
