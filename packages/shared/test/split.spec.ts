/**
 * PLAN A-3 대응: splitTeams() — SC-1 ~ SC-6.
 */
import { describe, expect, it } from "vitest";
import { splitTeams } from "../src/balance/split";
import { decideTeamCount } from "../src/balance/team-count";
import { TARGET_POWER_STD } from "../src/constants";
import { generateRandomRoster } from "./fixtures/roster";
import type { SplitPlayer } from "../src/types";

function teamCountFor(n: number): 2 | 3 {
  const result = decideTeamCount(n);
  if (!result.ok) throw new Error("테스트 로스터가 10명 미만입니다.");
  return result.teamCount;
}

describe("splitTeams — SC-1 전력 균형 (프로퍼티 테스트, 시드 고정 100케이스)", () => {
  it("무작위 생성한 100개 인원 구성(10~18명)에서 팀 평균 전력의 표준편차가 전부 2.0 이하다", () => {
    const failures: Array<{ seed: number; n: number; powerStd: number }> = [];

    for (let seed = 1; seed <= 100; seed++) {
      const n = 10 + (seed % 9); // 10~18명을 고르게 순회
      const players = generateRandomRoster(seed, n);
      const teamCount = teamCountFor(n);
      const { metrics } = splitTeams(players, { teamCount, seed });

      if (metrics.powerStd > TARGET_POWER_STD) {
        failures.push({ seed, n, powerStd: metrics.powerStd });
      }
    }

    expect(failures).toEqual([]);
  });
});

describe("splitTeams — SC-2 그리디 대비 개선 증명 (벤치)", () => {
  it("스네이크 드래프트만 했을 때 대비 hill-climbing 후 평균 개선율을 출력한다", () => {
    const samples: Array<{
      baselineStd: number;
      finalStd: number;
      improvementPct: number;
    }> = [];

    for (let seed = 1; seed <= 100; seed++) {
      const n = 10 + (seed % 9);
      const players = generateRandomRoster(seed + 1000, n);
      const teamCount = teamCountFor(n);
      const { metrics } = splitTeams(players, { teamCount, seed });
      samples.push({
        baselineStd: metrics.baselineStd,
        finalStd: metrics.powerStd,
        improvementPct: metrics.improvementPct,
      });
    }

    const avgBaselineStd = average(samples.map((s) => s.baselineStd));
    const avgFinalStd = average(samples.map((s) => s.finalStd));
    const avgImprovementPct = average(samples.map((s) => s.improvementPct));

    // README에 그대로 붙일 수 있는 형태로 출력한다(SC-2 산출물)
    // eslint-disable-next-line no-console
    console.log(
      [
        "",
        "=== SC-2: 스네이크 드래프트만 vs + hill-climbing (100케이스 평균) ===",
        `스네이크 드래프트만(baseline) 평균 표준편차: ${avgBaselineStd.toFixed(3)}`,
        `+ hill-climbing 후 평균 표준편차:            ${avgFinalStd.toFixed(3)}`,
        `평균 비용(cost) 개선율:                       ${avgImprovementPct.toFixed(2)}%`,
        "======================================================================",
        "",
      ].join("\n"),
    );

    expect(avgFinalStd).toBeLessThanOrEqual(avgBaselineStd);
    expect(avgImprovementPct).toBeGreaterThan(0);
  });
});

function average(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

describe("splitTeams — SC-3 골키퍼 제약", () => {
  it("GK가 팀 수 이상이면 모든 팀에 GK가 1명 이상 배정된다", () => {
    const players = generateRandomRoster(555, 15);
    // GOLEIRO를 최소 3명으로 강제 보정
    let gkCount = players.filter((p) => p.position === "GOLEIRO").length;
    for (const p of players) {
      if (gkCount >= 3) break;
      if (p.position !== "GOLEIRO") {
        p.position = "GOLEIRO";
        gkCount++;
      }
    }

    const { squads } = splitTeams(players, { teamCount: 3, seed: 1 });
    for (const squad of squads) {
      expect(squad.needsTemporaryKeeper).toBe(false);
      expect(squad.members.some((m) => m.position === "GOLEIRO")).toBe(true);
    }
  });

  it("GK가 부족하면 부족한 팀에만 needsTemporaryKeeper가 서고 예외를 던지지 않는다", () => {
    const players: SplitPlayer[] = generateRandomRoster(777, 15).map((p) => ({
      ...p,
      position: p.position === "GOLEIRO" ? "ALA" : p.position,
    }));
    // GK를 정확히 1명만 남긴다(팀 수 3보다 적음)
    players[0] = { ...players[0], position: "GOLEIRO" };

    expect(() => splitTeams(players, { teamCount: 3, seed: 1 })).not.toThrow();

    const { squads } = splitTeams(players, { teamCount: 3, seed: 1 });
    const withKeeper = squads.filter((s) => !s.needsTemporaryKeeper);
    const withoutKeeper = squads.filter((s) => s.needsTemporaryKeeper);
    expect(withKeeper.length).toBe(1);
    expect(withoutKeeper.length).toBe(2);
  });

  it("GK가 팀 수보다 많아도(초과분) 모든 팀에 GK가 배정되고 예외를 던지지 않는다", () => {
    const players: SplitPlayer[] = generateRandomRoster(888, 15).map(
      (p, i) => ({
        ...p,
        position: i < 5 ? "GOLEIRO" : p.position,
      }),
    );

    expect(() => splitTeams(players, { teamCount: 3, seed: 1 })).not.toThrow();
    const { squads } = splitTeams(players, { teamCount: 3, seed: 1 });
    for (const squad of squads) {
      expect(squad.members.some((m) => m.position === "GOLEIRO")).toBe(true);
    }
  });
});

describe("splitTeams — SC-4 팀 인원 불변식", () => {
  it("어떤 입력에서도 팀 간 인원 차이가 1명 이하다(100케이스)", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const n = 10 + (seed % 9);
      const players = generateRandomRoster(seed + 2000, n);
      const teamCount = teamCountFor(n);
      const { squads } = splitTeams(players, { teamCount, seed });

      const sizes = squads.map((s) => s.members.length);
      const diff = Math.max(...sizes) - Math.min(...sizes);
      expect(diff).toBeLessThanOrEqual(1);

      // 부수 확인: 전원이 정확히 한 스쿼드에만 속한다(인원 총합 보존)
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(players.length);
    }
  });

  it("GK 부족으로 초기 배정이 불균형해도(0/1 시작) 최종 인원차는 1 이하로 자기 교정된다", () => {
    // GK 1명뿐인 15명(3팀) — GK 선배정 직후 사이즈가 [1,0,0]이 되는 케이스
    const players: SplitPlayer[] = generateRandomRoster(999, 15).map((p) => ({
      ...p,
      position: p.position === "GOLEIRO" ? "ALA" : p.position,
    }));
    players[0] = { ...players[0], position: "GOLEIRO" };

    const { squads } = splitTeams(players, { teamCount: 3, seed: 1 });
    const sizes = squads.map((s) => s.members.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
});

describe("splitTeams — SC-5 결정론", () => {
  it("같은 입력 + 같은 seed는 여러 번 실행해도 결과가 완전히 동일하다", () => {
    const players = generateRandomRoster(321, 16);
    const first = splitTeams(players, { teamCount: 3, seed: 42 });

    for (let i = 0; i < 50; i++) {
      const repeat = splitTeams(players, { teamCount: 3, seed: 42 });
      expect(repeat).toEqual(first);
    }
  });

  it("seed를 바꾸면 결과가 달라진다(동점 구간의 셔플이 seed에 의해서만 바뀐다)", () => {
    // 전원 동점(같은 rating·같은 스탯 → 같은 power)으로 구성해, seed가 흔들 수 있는
    // 유일한 변수인 "동점 셔플 순서"가 실제로 결과에 반영되는지를 검증한다.
    const players: SplitPlayer[] = Array.from({ length: 15 }, (_, i) => ({
      id: `tie-${i}`,
      kind: "USER" as const,
      name: `동점선수${i}`,
      rating: "B" as const,
      position: i < 3 ? ("GOLEIRO" as const) : ("ALA" as const),
      power: 57,
    }));

    const results = [1, 2, 3, 4, 5].map((seed) =>
      splitTeams(players, { teamCount: 3, seed }),
    );
    const serialized = results.map((r) => JSON.stringify(r.squads));
    const distinctCount = new Set(serialized).size;
    expect(distinctCount).toBeGreaterThan(1);
  });
});

describe("splitTeams — SC-6 성능", () => {
  it("18명 기준 실행 시간 p95가 50ms 미만이다", () => {
    const players = generateRandomRoster(2024, 18);
    const durations: number[] = [];

    // JIT 워밍업(측정에서 제외)
    for (let i = 0; i < 5; i++) {
      splitTeams(players, { teamCount: 3, seed: i });
    }

    const runs = 60;
    for (let i = 0; i < runs; i++) {
      const start = performance.now();
      splitTeams(players, { teamCount: 3, seed: i });
      durations.push(performance.now() - start);
    }

    durations.sort((a, b) => a - b);
    const p95Index = Math.floor(durations.length * 0.95);
    const p95 = durations[p95Index];

    // eslint-disable-next-line no-console
    console.log(
      `SC-6: 18명 splitTeams() p95 = ${p95.toFixed(2)}ms (runs=${runs})`,
    );
    expect(p95).toBeLessThan(50);
  });
});

describe("splitTeams — 용병(GUEST) 포함", () => {
  it("kind: GUEST인 선수도 USER와 동일하게 배정·비용 계산에 포함된다", () => {
    const players = generateRandomRoster(111, 12);
    expect(players.some((p) => p.kind === "GUEST")).toBe(true);

    const { squads, metrics } = splitTeams(players, { teamCount: 2, seed: 1 });
    const totalAssigned = squads.reduce((sum, s) => sum + s.members.length, 0);
    expect(totalAssigned).toBe(players.length);
    expect(metrics.powerStd).toBeGreaterThanOrEqual(0);
  });
});
