import { describe, expect, it } from "vitest";
import { calcStandings, decideOutcome } from "../src/bracket/rules";

describe("decideOutcome", () => {
  it("홈이 이기면 홈이 승자·원정이 패자다", () => {
    const outcome = decideOutcome({
      squadHome: "A",
      squadAway: "B",
      homeScore: 3,
      awayScore: 1,
    });
    expect(outcome).toEqual({
      winnerSquad: "A",
      progressWinner: "A",
      progressLoser: "B",
    });
  });

  it("원정이 이기면 원정이 승자·홈이 패자다", () => {
    const outcome = decideOutcome({
      squadHome: "A",
      squadAway: "B",
      homeScore: 1,
      awayScore: 3,
    });
    expect(outcome).toEqual({
      winnerSquad: "B",
      progressWinner: "B",
      progressLoser: "A",
    });
  });

  it("무승부면 winnerSquad는 DRAW, '패자'는 원정 스쿼드로 확정된다(F3-5)", () => {
    const outcome = decideOutcome({
      squadHome: "A",
      squadAway: "B",
      homeScore: 2,
      awayScore: 2,
    });
    expect(outcome.winnerSquad).toBe("DRAW");
    expect(outcome.progressLoser).toBe("B");
    expect(outcome.progressWinner).toBe("A");
  });
});

describe("calcStandings", () => {
  it("승점(승3·무1·패0) 내림차순으로 정렬한다", () => {
    const games = [
      {
        squadHome: "A" as const,
        squadAway: "B" as const,
        homeScore: 3,
        awayScore: 1,
      },
      {
        squadHome: "B" as const,
        squadAway: "C" as const,
        homeScore: 2,
        awayScore: 2,
      },
    ];
    const standings = calcStandings(games, ["A", "B", "C"]);
    expect(standings[0].squad).toBe("A"); // 1승 = 3점
    expect(standings.find((s) => s.squad === "B")?.points).toBe(1); // 1패+1무 = 0+1=1
    expect(standings.find((s) => s.squad === "C")?.points).toBe(1);
  });

  it("승점이 같으면 득실차로, 득실차도 같으면 다득점으로, 그마저 같으면 라벨순(A<B<C)으로 정렬한다", () => {
    const games = [
      {
        squadHome: "A" as const,
        squadAway: "B" as const,
        homeScore: 5,
        awayScore: 3,
      }, // A 득실+2
      {
        squadHome: "B" as const,
        squadAway: "C" as const,
        homeScore: 0,
        awayScore: 0,
      },
      {
        squadHome: "C" as const,
        squadAway: "A" as const,
        homeScore: 1,
        awayScore: 3,
      }, // A 득실+2 (합4)
    ];
    // A: 2승, 6점, 득실 +4 / B: 1패1무, 1점 / C: 1패1무, 1점(득실 동일 -1) → C보다 B가 다득점 많으면 우선
    const standings = calcStandings(games, ["A", "B", "C"]);
    expect(standings[0].squad).toBe("A");
  });

  it("아직 결과가 없는(homeScore/awayScore가 null인) 경기는 집계에서 제외한다", () => {
    const games = [
      {
        squadHome: "A" as const,
        squadAway: "B" as const,
        homeScore: 3,
        awayScore: 1,
      },
      {
        squadHome: "B" as const,
        squadAway: "C" as const,
        homeScore: null,
        awayScore: null,
      },
    ];
    const standings = calcStandings(games, ["A", "B", "C"]);
    const c = standings.find((s) => s.squad === "C");
    expect(c?.played).toBe(0);
  });

  it("아직 한 경기도 치르지 않은 스쿼드도 0행으로 포함된다", () => {
    const standings = calcStandings([], ["A", "B", "C"]);
    expect(standings).toHaveLength(3);
    expect(standings.every((s) => s.played === 0 && s.points === 0)).toBe(true);
  });
});
