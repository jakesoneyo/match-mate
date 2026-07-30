/**
 * 팀 분할 품질을 하나의 숫자로 요약하는 비용 함수.
 * cost = powerStd + 1.5 * positionPenalty + gkPenalty (ARCHITECTURE 4-2)
 */
import { GK_PENALTY, POSITION_PENALTY_WEIGHT } from "../constants";
import type { Position, SquadAssignment } from "../types";

export interface CostBreakdown {
  /** 팀 평균 전력의 표본표준편차 — 밸런스 품질의 주 지표(SC-1) */
  powerStd: number;
  positionPenalty: number;
  gkPenalty: number;
  cost: number;
}

const ALL_POSITIONS: Position[] = ["PIVO", "ALA", "FIXO", "GOLEIRO"];

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** 표본표준편차(n-1 분모). 팀이 1개뿐이면 편차를 정의할 수 없으므로 0을 반환한다 */
export function sampleStdDev(values: readonly number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (n - 1);
  return Math.sqrt(variance);
}

function teamMeanPower(members: SquadAssignment["members"]): number {
  return mean(members.map((p) => p.power));
}

/**
 * 왜 팀 합이 아니라 팀 평균인가: 인원이 7명인 팀도 6명인 팀도 피치 위에는 5명씩만
 * 올라간다. 합으로 비교하면 인원이 많은 팀이 항상 "강팀"으로 계산되어 엉뚱한 보정이
 * 들어간다(ARCHITECTURE 4-2). 팀 인원 차는 최대 1명(SC-4)이라 평균이 체감 전력에 가깝다.
 */
export function calcCost(squads: readonly SquadAssignment[]): CostBreakdown {
  const teamMeans = squads.map((s) => teamMeanPower(s.members));
  const powerStd = sampleStdDev(teamMeans);

  const positionPenalty = ALL_POSITIONS.reduce((sum, pos) => {
    const counts = squads.map(
      (s) => s.members.filter((m) => m.position === pos).length,
    );
    return sum + sampleStdDev(counts);
  }, 0);

  const gkMissingTeams = squads.filter(
    (s) => !s.members.some((m) => m.position === "GOLEIRO"),
  ).length;
  const gkPenalty = gkMissingTeams * GK_PENALTY;

  const cost = powerStd + POSITION_PENALTY_WEIGHT * positionPenalty + gkPenalty;

  return { powerStd, positionPenalty, gkPenalty, cost };
}
