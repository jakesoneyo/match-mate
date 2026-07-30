/**
 * 확정 참석 인원 수만으로 팀 수(2 또는 3)를 결정한다(F2-1).
 */
import { MIN_PLAYERS, THREE_TEAM_MAX, THREE_TEAM_MIN } from "../constants";

export type TeamCountResult =
  | { ok: false; reason: "NOT_ENOUGH_PLAYERS" }
  | { ok: true; teamCount: 2 | 3; overflow: boolean };

/**
 * n < 10: 분할 거부 · 10~14: 2팀 · 15~18: 3팀 · 19+: 3팀 + 초과 인원 경고(overflow).
 * 인원이 넘쳐도 예외를 던지지 않는다 — 초과분 처리는 호출부(팀 관리 화면)의 몫이다.
 */
export function decideTeamCount(n: number): TeamCountResult {
  if (n < MIN_PLAYERS) {
    return { ok: false, reason: "NOT_ENOUGH_PLAYERS" };
  }
  if (n < THREE_TEAM_MIN) {
    return { ok: true, teamCount: 2, overflow: false };
  }
  if (n <= THREE_TEAM_MAX) {
    return { ok: true, teamCount: 3, overflow: false };
  }
  return { ok: true, teamCount: 3, overflow: true };
}
