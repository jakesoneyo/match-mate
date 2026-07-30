import { describe, expect, it } from "vitest";
import { calcCost, sampleStdDev } from "../src/balance/cost";
import type { SplitPlayer, SquadAssignment } from "../src/types";

function player(
  id: string,
  power: number,
  position: SplitPlayer["position"] = "ALA",
): SplitPlayer {
  return { id, kind: "USER", name: id, rating: "B", position, power };
}

describe("sampleStdDev", () => {
  it("값이 1개 이하면 0을 반환한다", () => {
    expect(sampleStdDev([])).toBe(0);
    expect(sampleStdDev([10])).toBe(0);
  });

  it("모든 값이 같으면 0이다", () => {
    expect(sampleStdDev([5, 5, 5])).toBe(0);
  });

  it("표본표준편차 공식(n-1 분모)을 따른다", () => {
    // [2,4,6]: mean=4, variance=((2-4)^2+(4-4)^2+(6-4)^2)/(3-1)=(4+0+4)/2=4, std=2
    expect(sampleStdDev([2, 4, 6])).toBeCloseTo(2, 5);
  });
});

describe("calcCost", () => {
  it("모든 팀 평균 전력이 같으면 powerStd는 0이다", () => {
    const squads: SquadAssignment[] = [
      { squad: "A", members: [player("a1", 60), player("a2", 60, "GOLEIRO")] },
      { squad: "B", members: [player("b1", 60), player("b2", 60, "GOLEIRO")] },
    ];
    expect(calcCost(squads).powerStd).toBe(0);
  });

  it("팀 평균 전력이 다르면 powerStd가 0보다 크다", () => {
    const squads: SquadAssignment[] = [
      { squad: "A", members: [player("a1", 90, "GOLEIRO")] },
      { squad: "B", members: [player("b1", 45, "GOLEIRO")] },
    ];
    expect(calcCost(squads).powerStd).toBeGreaterThan(0);
  });

  it("GK가 없는 팀 수만큼 gkPenalty가 붙는다", () => {
    const squads: SquadAssignment[] = [
      { squad: "A", members: [player("a1", 60, "GOLEIRO")] },
      { squad: "B", members: [player("b1", 60)] }, // GK 없음
      { squad: "C", members: [player("c1", 60)] }, // GK 없음
    ];
    const cost = calcCost(squads);
    expect(cost.gkPenalty).toBe(20); // 10 * 2
  });

  it("포지션 분포가 팀마다 다르면 positionPenalty가 0보다 크다", () => {
    const squads: SquadAssignment[] = [
      {
        squad: "A",
        members: [
          player("a1", 60, "PIVO"),
          player("a2", 60, "PIVO"),
          player("a3", 60, "GOLEIRO"),
        ],
      },
      {
        squad: "B",
        members: [player("b1", 60, "ALA"), player("b2", 60, "GOLEIRO")],
      },
    ];
    expect(calcCost(squads).positionPenalty).toBeGreaterThan(0);
  });

  it("cost = powerStd + 1.5*positionPenalty + gkPenalty", () => {
    const squads: SquadAssignment[] = [
      { squad: "A", members: [player("a1", 70, "GOLEIRO"), player("a2", 50)] },
      { squad: "B", members: [player("b1", 60), player("b2", 55, "GOLEIRO")] },
    ];
    const result = calcCost(squads);
    expect(result.cost).toBeCloseTo(
      result.powerStd + 1.5 * result.positionPenalty + result.gkPenalty,
      6,
    );
  });
});
