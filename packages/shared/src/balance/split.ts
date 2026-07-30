/**
 * ⭐ 밸런스 팀 자동 분할 — 이 프로젝트의 알고리즘 본체.
 *
 * 다중 목적(전력 균형 + 포지션 분산 + GK 하드 제약)을 동시에 만족하는 다방향 분할은
 * NP-hard(multiway number partitioning)다. 최적해 대신 "임계값 이하를 몇 ms 안에,
 * 언제나 같은 답으로" 뽑는 것이 목표다(ARCHITECTURE 4-3).
 *
 * 파이프라인: GK 선배정 → 나머지 전력 내림차순 정렬(동점은 seed 셔플) → 스네이크 드래프트
 * → hill-climbing(1:1 스왑). DB·소켓·시간을 모르는 순수 함수라 유닛테스트에 DB가 필요 없다.
 */
import { calcCost } from "./cost";
import { MAX_SWAP_ITERATIONS, TARGET_POWER_STD } from "../constants";
import { mulberry32, seededShuffle } from "../rng";
import type { Squad, SplitPlayer, SquadAssignment } from "../types";

export interface SplitTeamsOptions {
  teamCount: 2 | 3;
  /** mulberry32에 넘길 시드. 같은 입력 + 같은 seed는 항상 같은 결과를 낸다(SC-5) */
  seed: number;
}

export interface SplitMetrics {
  powerStd: number;
  cost: number;
  iterations: number;
  /** powerStd가 TARGET_POWER_STD 이하로 내려왔는가 — false여도 에러가 아니다(ARCHITECTURE 10-2) */
  converged: boolean;
  /** 스네이크 드래프트 직후(hill-climbing 전) 표준편차 — 개선율 산출의 분모(SC-2) */
  baselineStd: number;
  /** (baselineCost - finalCost) / baselineCost * 100. 그리디 대비 개선을 수치로 증명한다 */
  improvementPct: number;
}

export interface SplitSquadResult {
  squad: Squad;
  meanPower: number;
  /** 이 스쿼드에 배정된 GOLEIRO가 한 명도 없다는 뜻 — 예외 대신 플래그로 알린다(SC-3) */
  needsTemporaryKeeper: boolean;
  members: SplitPlayer[];
}

export interface SplitTeamsResult {
  squads: SplitSquadResult[];
  metrics: SplitMetrics;
}

const SQUAD_LABELS: Squad[] = ["A", "B", "C"];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * 전력 내림차순 정렬. 동점 구간은 seed PRNG로 셔플한다 — 사전순 등 임의 규칙 대신
 * "재추첨"(seed 변경)이 결과를 바꿀 수 있는 유일한 통로가 되게 하기 위함이다.
 */
function sortDescWithSeededTieBreak(
  players: readonly SplitPlayer[],
  rng: () => number,
): SplitPlayer[] {
  const sorted = [...players].sort((a, b) => b.power - a.power);
  const result: SplitPlayer[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].power === sorted[i].power) j++;
    const group = sorted.slice(i, j);
    result.push(...(group.length > 1 ? seededShuffle(group, rng) : group));
    i = j;
  }
  return result;
}

/**
 * 다음 선수를 받을 스쿼드를 고른다. 항상 "현재 인원이 가장 적은 스쿼드"에 배정하므로
 * 인원 차는 어떤 시점에도 1명을 넘지 않는다(SC-4가 구조적으로 보장되는 이유).
 *
 * 동점(인원이 같은 스쿼드가 여럿)일 때는 `forward` 방향에 따라 오름차순/내림차순으로
 * 고른다. 이 방향을 매 "라운드"(모든 스쿼드 인원이 다시 같아질 때)마다 뒤집으면
 * 결과적으로 GK 선배정이 만든 불균형까지 자연스럽게 흡수하면서 고전적인 스네이크
 * 드래프트(1→2→3→3→2→1)와 동일한 배정 순서를 재현한다.
 */
function pickMinSquadIndex(state: {
  sizes: number[];
  forward: boolean;
}): number {
  const minSize = Math.min(...state.sizes);
  const candidates: number[] = [];
  for (let i = 0; i < state.sizes.length; i++) {
    if (state.sizes[i] === minSize) candidates.push(i);
  }
  const chosen = state.forward
    ? candidates[0]
    : candidates[candidates.length - 1];
  state.sizes[chosen] += 1;

  const newMin = Math.min(...state.sizes);
  const newMax = Math.max(...state.sizes);
  if (newMin === newMax) state.forward = !state.forward;

  return chosen;
}

/** 스왑이 GK 하드 제약을 깨는지 확인한다 — 팀의 유일한 GK를 빼가는 스왑만 금지한다 */
function breaksGkConstraint(
  squadA: SquadAssignment,
  squadB: SquadAssignment,
  a: SplitPlayer,
  b: SplitPlayer,
): boolean {
  const gkCountA = squadA.members.filter(
    (m) => m.position === "GOLEIRO",
  ).length;
  const gkCountB = squadB.members.filter(
    (m) => m.position === "GOLEIRO",
  ).length;
  if (a.position === "GOLEIRO" && gkCountA === 1 && b.position !== "GOLEIRO") {
    return true;
  }
  if (b.position === "GOLEIRO" && gkCountB === 1 && a.position !== "GOLEIRO") {
    return true;
  }
  return false;
}

interface SwapCandidate {
  squadIndexA: number;
  memberIndexA: number;
  squadIndexB: number;
  memberIndexB: number;
  costDelta: number;
  idPair: [string, string];
}

function lexLess(a: [string, string], b: [string, string]): boolean {
  if (a[0] !== b[0]) return a[0] < b[0];
  return a[1] < b[1];
}

/**
 * 모든 1:1 스왑 후보(≤153개, n≤18) 중 비용을 가장 많이 낮추는 스왑을 찾는다.
 * 동점 스왑은 (costDelta, idA, idB) 사전순으로 골라 결정론을 보장한다(ARCHITECTURE 4-3).
 */
function findBestSwap(
  squads: SquadAssignment[],
  currentCost: number,
): SwapCandidate | null {
  let best: SwapCandidate | null = null;

  for (let i = 0; i < squads.length; i++) {
    for (let j = i + 1; j < squads.length; j++) {
      const membersA = squads[i].members;
      const membersB = squads[j].members;

      for (let ai = 0; ai < membersA.length; ai++) {
        for (let bi = 0; bi < membersB.length; bi++) {
          const a = membersA[ai];
          const b = membersB[bi];
          if (breaksGkConstraint(squads[i], squads[j], a, b)) continue;

          membersA[ai] = b;
          membersB[bi] = a;
          const newCost = calcCost(squads).cost;
          membersA[ai] = a;
          membersB[bi] = b;

          const costDelta = newCost - currentCost;
          if (costDelta >= 0) continue; // 개선되지 않는 스왑은 후보에서 제외

          const idPair: [string, string] =
            a.id < b.id ? [a.id, b.id] : [b.id, a.id];
          const isBetter =
            !best ||
            costDelta < best.costDelta ||
            (costDelta === best.costDelta && lexLess(idPair, best.idPair));

          if (isBetter) {
            best = {
              squadIndexA: i,
              memberIndexA: ai,
              squadIndexB: j,
              memberIndexB: bi,
              costDelta,
              idPair,
            };
          }
        }
      }
    }
  }

  return best;
}

function applySwap(squads: SquadAssignment[], swap: SwapCandidate): void {
  const membersA = squads[swap.squadIndexA].members;
  const membersB = squads[swap.squadIndexB].members;
  const a = membersA[swap.memberIndexA];
  const b = membersB[swap.memberIndexB];
  membersA[swap.memberIndexA] = b;
  membersB[swap.memberIndexB] = a;
}

/**
 * 선수 배열을 teamCount개 스쿼드로 밸런스 있게 나눈다.
 *
 * @param players 전력 점수(power)까지 계산 완료된 선수 목록(용병 포함, F2-6)
 * @param options teamCount(2|3)와 seed. seed가 같으면 결과도 항상 같다(SC-5)
 * @returns 스쿼드별 배정 결과 + 품질 지표(powerStd·cost·iterations·converged 등)
 */
export function splitTeams(
  players: readonly SplitPlayer[],
  options: SplitTeamsOptions,
): SplitTeamsResult {
  const { teamCount, seed } = options;
  const squadLabels = SQUAD_LABELS.slice(0, teamCount);
  const rng = mulberry32(seed);

  const gkPlayers = players.filter((p) => p.position === "GOLEIRO");
  const nonGkPlayers = players.filter((p) => p.position !== "GOLEIRO");

  const gkSorted = sortDescWithSeededTieBreak(gkPlayers, rng);
  const preassignedGk = gkSorted.slice(0, teamCount);
  const overflowGk = gkSorted.slice(teamCount);

  const remainingPool = sortDescWithSeededTieBreak(
    [...overflowGk, ...nonGkPlayers],
    rng,
  );

  const squads: SquadAssignment[] = squadLabels.map((squad) => ({
    squad,
    members: [],
  }));
  const draftState = { sizes: squadLabels.map(() => 0), forward: true };

  // ② GK 선배정 — 부족하면 needsTemporaryKeeper로만 알리고 예외는 던지지 않는다(SC-3)
  for (const gk of preassignedGk) {
    const idx = pickMinSquadIndex(draftState);
    squads[idx].members.push(gk);
  }
  // ③④ 나머지를 스네이크 드래프트로 배정
  for (const p of remainingPool) {
    const idx = pickMinSquadIndex(draftState);
    squads[idx].members.push(p);
  }

  const baselineCost = calcCost(squads);
  const baselineStd = baselineCost.powerStd;

  // ⑤ hill-climbing — 개선 스왑 없음 / powerStd ≤ 임계값 / 최대 반복 중 하나로 종료
  let iterations = 0;
  let currentCost = baselineCost;
  while (
    iterations < MAX_SWAP_ITERATIONS &&
    currentCost.powerStd > TARGET_POWER_STD
  ) {
    const best = findBestSwap(squads, currentCost.cost);
    if (!best) break;
    applySwap(squads, best);
    currentCost = calcCost(squads);
    iterations++;
  }

  const converged = currentCost.powerStd <= TARGET_POWER_STD;
  const improvementPct =
    baselineCost.cost > 0
      ? ((baselineCost.cost - currentCost.cost) / baselineCost.cost) * 100
      : 0;

  const resultSquads: SplitSquadResult[] = squads.map((s) => ({
    squad: s.squad,
    meanPower: round2(mean(s.members.map((m) => m.power))),
    needsTemporaryKeeper: !s.members.some((m) => m.position === "GOLEIRO"),
    members: s.members,
  }));

  return {
    squads: resultSquads,
    metrics: {
      powerStd: round2(currentCost.powerStd),
      cost: round2(currentCost.cost),
      iterations,
      converged,
      baselineStd: round2(baselineStd),
      improvementPct: round2(improvementPct),
    },
  };
}
