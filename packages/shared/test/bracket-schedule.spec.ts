/**
 * PLAN A-4 대응: generateSchedule() — SC-7 ~ SC-9.
 */
import { describe, expect, it } from "vitest";
import { generateSchedule } from "../src/bracket/schedule";
import type { PlayedGame } from "../src/bracket/rules";
import type { Squad } from "../src/types";

describe("generateSchedule — SC-7 대진 룰북 (사이클 1)", () => {
  it("결과가 없으면 다음 경기는 오프닝 페어(G1)다", () => {
    const result = generateSchedule([], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    expect(result.nextGame).toEqual({ gameNo: 1, home: "A", away: "B" });
  });

  it("G1 결과 후 G2는 'G1 패자 vs 남은 스쿼드'다", () => {
    const g1: PlayedGame = {
      gameNo: 1,
      squadHome: "A",
      squadAway: "B",
      homeScore: 3,
      awayScore: 2,
    };
    const result = generateSchedule([g1], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    expect(result.nextGame).toEqual({ gameNo: 2, home: "B", away: "C" }); // B가 패자
  });

  it("G2 결과 후 G3는 'G1 승자 vs 남은 스쿼드'다", () => {
    const g1: PlayedGame = {
      gameNo: 1,
      squadHome: "A",
      squadAway: "B",
      homeScore: 3,
      awayScore: 2,
    };
    const g2: PlayedGame = {
      gameNo: 2,
      squadHome: "B",
      squadAway: "C",
      homeScore: 2,
      awayScore: 1,
    };
    const result = generateSchedule([g1, g2], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    expect(result.nextGame).toEqual({ gameNo: 3, home: "A", away: "C" }); // A가 G1 승자
  });

  it("3경기 후 전원이 정확히 2경기를 뛰고 1경기를 쉰다", () => {
    const g1: PlayedGame = {
      gameNo: 1,
      squadHome: "A",
      squadAway: "B",
      homeScore: 3,
      awayScore: 2,
    };
    const g2: PlayedGame = {
      gameNo: 2,
      squadHome: "B",
      squadAway: "C",
      homeScore: 2,
      awayScore: 1,
    };
    const g3: PlayedGame = {
      gameNo: 3,
      squadHome: "A",
      squadAway: "C",
      homeScore: 1,
      awayScore: 1,
    };
    const result = generateSchedule([g1, g2, g3], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });

    const standings = result.standings;
    for (const s of standings) {
      expect(s.played).toBe(2);
    }
  });

  it("무승부 시에도 결정론이 유지된다 — 패자는 원정 스쿼드로 확정된다(F3-5)", () => {
    const g1Draw: PlayedGame = {
      gameNo: 1,
      squadHome: "A",
      squadAway: "B",
      homeScore: 2,
      awayScore: 2,
    };
    const result = generateSchedule([g1Draw], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    // 무승부의 '패자'는 원정(B) → G2 = B vs C
    expect(result.nextGame).toEqual({ gameNo: 2, home: "B", away: "C" });
  });
});

describe("generateSchedule — 사이클 2 이후: 순위 1위 vs 2위", () => {
  it("사이클 1 완료 후 G4는 직전 순위 1위 vs 2위, 3위는 대기한다", () => {
    const g1: PlayedGame = {
      gameNo: 1,
      squadHome: "A",
      squadAway: "B",
      homeScore: 3,
      awayScore: 2,
    }; // A승
    const g2: PlayedGame = {
      gameNo: 2,
      squadHome: "B",
      squadAway: "C",
      homeScore: 2,
      awayScore: 1,
    }; // B승
    const g3: PlayedGame = {
      gameNo: 3,
      squadHome: "A",
      squadAway: "C",
      homeScore: 2,
      awayScore: 0,
    }; // A승
    // 순위: A(6점,2승) > B(3점,1승1패) > C(0점,2패)
    const result = generateSchedule([g1, g2, g3], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    expect(result.nextGame).toEqual({ gameNo: 4, home: "A", away: "B" });
  });
});

describe("generateSchedule — SC-8 정정 재계산 + 멱등성", () => {
  const g1: PlayedGame = {
    gameNo: 1,
    squadHome: "A",
    squadAway: "B",
    homeScore: 3,
    awayScore: 2,
  }; // A승
  const g2Original: PlayedGame = {
    gameNo: 2,
    squadHome: "B",
    squadAway: "C",
    homeScore: 2,
    awayScore: 1,
  }; // B승
  const g3: PlayedGame = {
    gameNo: 3,
    squadHome: "A",
    squadAway: "C",
    homeScore: 2,
    awayScore: 0,
  }; // A승

  it("같은 결과 로그로 두 번 계산하면 결과가 완전히 동일하다(멱등성)", () => {
    const results = [g1, g2Original, g3];
    const first = generateSchedule(results, {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    const second = generateSchedule(results, {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    expect(second).toEqual(first);
  });

  it("Game2 결과를 정정하면 이후 사이클(Game4)의 대진이 새 결과에 맞게 재계산된다", () => {
    const before = generateSchedule([g1, g2Original, g3], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });
    expect(before.nextGame).toEqual({ gameNo: 4, home: "A", away: "B" }); // 순위: A,B,C

    // G2 승자를 반대로 정정: B가 아니라 C가 이긴 것으로
    const g2Flipped: PlayedGame = {
      gameNo: 2,
      squadHome: "B",
      squadAway: "C",
      homeScore: 1,
      awayScore: 2,
    };
    const after = generateSchedule([g1, g2Flipped, g3], {
      squadCount: 3,
      openingPair: ["A", "B"],
    });

    // 새 순위: A(6점) > C(3점, g2승+g3패) > B(0점, g1패+g2패) → G4 = A vs C
    expect(after.nextGame).toEqual({ gameNo: 4, home: "A", away: "C" });
    expect(after.nextGame).not.toEqual(before.nextGame);
  });
});

describe("generateSchedule — SC-9 로테이션 공정성 (12경기 · 4사이클 시뮬레이션)", () => {
  it("팀별 출전 수 편차가 1 이하이고, 연속 3경기 이상 쉬는 팀이 없다", () => {
    let results: PlayedGame[] = [];
    const restingSquads: Squad[] = [];

    for (let i = 0; i < 12; i++) {
      const { nextGame } = generateSchedule(results, {
        squadCount: 3,
        openingPair: ["A", "B"],
      });
      const rest = (["A", "B", "C"] as Squad[]).find(
        (s) => s !== nextGame.home && s !== nextGame.away,
      )!;
      restingSquads.push(rest);

      // 홈이 항상 2:1로 이기는 것으로 진행 — 구조적 성질(출전 수·연속휴식) 검증이 목적이라
      // 실제 스코어 자체는 중요하지 않다.
      results = [
        ...results,
        {
          gameNo: nextGame.gameNo,
          squadHome: nextGame.home,
          squadAway: nextGame.away,
          homeScore: 2,
          awayScore: 1,
        },
      ];
    }

    const finalStandings = generateSchedule(results, {
      squadCount: 3,
      openingPair: ["A", "B"],
    }).standings;

    const playedCounts = finalStandings.map((s) => s.played);
    expect(
      Math.max(...playedCounts) - Math.min(...playedCounts),
    ).toBeLessThanOrEqual(1);
    // 3팀이 12경기(4사이클)를 도는 구조상 전원 정확히 8경기씩이어야 한다
    expect(playedCounts.every((p) => p === 8)).toBe(true);

    for (let i = 0; i <= restingSquads.length - 3; i++) {
      const window = [
        restingSquads[i],
        restingSquads[i + 1],
        restingSquads[i + 2],
      ];
      const allSame = window[0] === window[1] && window[1] === window[2];
      expect(allSame).toBe(false);
    }
  });
});

describe("generateSchedule — 2팀 모드", () => {
  it("대진은 결과와 무관하게 항상 A vs B 반복이다(F3-7)", () => {
    const empty = generateSchedule([], { squadCount: 2 });
    expect(empty.nextGame).toEqual({ gameNo: 1, home: "A", away: "B" });

    const afterOneGame = generateSchedule(
      [
        {
          gameNo: 1,
          squadHome: "A",
          squadAway: "B",
          homeScore: 5,
          awayScore: 0,
        },
      ],
      { squadCount: 2 },
    );
    expect(afterOneGame.nextGame).toEqual({ gameNo: 2, home: "A", away: "B" });
  });
});
