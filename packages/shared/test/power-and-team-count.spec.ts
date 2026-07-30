/**
 * PLAN A-2 대응: calcPlayerPower · decideTeamCount 유닛테스트.
 */
import { describe, expect, it } from "vitest";
import { calcPlayerPower } from "../src/balance/power";
import { decideTeamCount } from "../src/balance/team-count";
import { RATING_POINT } from "../src/constants";

describe("calcPlayerPower", () => {
  it("0경기 신입은 승률·출석률이 정확히 중앙값(0.5)으로 취급된다", () => {
    const power = calcPlayerPower({
      rating: "B",
      wins: 0,
      games: 0,
      attended: 0,
      opportunities: 0,
    });
    // 0.7*60 + 0.2*50 + 0.1*50 = 42 + 10 + 5 = 57
    expect(power).toBeCloseTo(0.7 * RATING_POINT.B + 0.2 * 50 + 0.1 * 50, 5);
  });

  it("같은 레이팅 안에서는 폼(승률·출석률)이 좋을수록 전력이 높다", () => {
    const goodForm = calcPlayerPower({
      rating: "A",
      wins: 8,
      games: 8,
      attended: 8,
      opportunities: 8,
    });
    const badForm = calcPlayerPower({
      rating: "A",
      wins: 0,
      games: 8,
      attended: 0,
      opportunities: 8,
    });
    expect(goodForm).toBeGreaterThan(badForm);
  });

  it("표본이 적을수록 축소추정이 중앙값 쪽으로 강하게 당긴다(1승 0패가 +20점 부풀리지 않는다)", () => {
    const oneWin = calcPlayerPower({
      rating: "B",
      wins: 1,
      games: 1,
      attended: 0,
      opportunities: 0,
    });
    // 순수 승률(100%)로 계산했다면 0.7*60 + 20 + 5 = 67. 축소추정 결과는 그보다 훨씬 낮아야 한다.
    expect(oneWin).toBeLessThan(0.7 * RATING_POINT.B + 20 + 5);
  });

  it("표본이 쌓일수록 실제 승률에 수렴한다", () => {
    const smallSample = calcPlayerPower({
      rating: "B",
      wins: 1,
      games: 1,
      attended: 0,
      opportunities: 0,
    });
    const largeSample = calcPlayerPower({
      rating: "B",
      wins: 20,
      games: 20,
      attended: 0,
      opportunities: 0,
    });
    // 표본이 커질수록 100% 승률의 실제 기여도가 커져 largeSample이 더 높아야 한다.
    expect(largeSample).toBeGreaterThan(smallSample);
  });

  it(
    "가중치 설계 불변식: 레이팅 격차(0.7*45=31.5)가 폼 요인의 이론적 최대 합(30)보다 크다 — " +
      "그래서 극단적 폼 차이로도 S 최악 폼이 C 최고 폼을 절대 못 넘지 못한다",
    () => {
      for (const games of [1, 3, 8, 20, 100]) {
        const sMinForm = calcPlayerPower({
          rating: "S",
          wins: 0,
          games,
          attended: 0,
          opportunities: games,
        });
        const cMaxForm = calcPlayerPower({
          rating: "C",
          wins: games,
          games,
          attended: games,
          opportunities: games,
        });
        expect(sMinForm).toBeGreaterThan(cMaxForm);
      }
    },
  );

  it("소수점 2자리로 반올림된 값을 반환한다", () => {
    const power = calcPlayerPower({
      rating: "S",
      wins: 3,
      games: 7,
      attended: 5,
      opportunities: 6,
    });
    expect(power).toBe(Math.round(power * 100) / 100);
  });
});

describe("decideTeamCount", () => {
  it("9명 이하는 분할을 거부한다", () => {
    expect(decideTeamCount(9)).toEqual({
      ok: false,
      reason: "NOT_ENOUGH_PLAYERS",
    });
    expect(decideTeamCount(0)).toEqual({
      ok: false,
      reason: "NOT_ENOUGH_PLAYERS",
    });
  });

  it("10~14명은 2팀", () => {
    expect(decideTeamCount(10)).toEqual({
      ok: true,
      teamCount: 2,
      overflow: false,
    });
    expect(decideTeamCount(14)).toEqual({
      ok: true,
      teamCount: 2,
      overflow: false,
    });
  });

  it("15~18명은 3팀", () => {
    expect(decideTeamCount(15)).toEqual({
      ok: true,
      teamCount: 3,
      overflow: false,
    });
    expect(decideTeamCount(18)).toEqual({
      ok: true,
      teamCount: 3,
      overflow: false,
    });
  });

  it("19명 이상은 3팀 + overflow 경고(예외를 던지지 않는다)", () => {
    expect(decideTeamCount(19)).toEqual({
      ok: true,
      teamCount: 3,
      overflow: true,
    });
    expect(decideTeamCount(30)).toEqual({
      ok: true,
      teamCount: 3,
      overflow: true,
    });
  });
});
