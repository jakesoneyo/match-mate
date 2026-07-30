/**
 * 알고리즘 상수 전량 (NFR A-3 — 매직 넘버 금지).
 * 값의 근거는 ARCHITECTURE.md 4장 · PLAN.md A-1을 그대로 따른다.
 */
import type { Rating } from "./types";

/** 레이팅 → 기본 전력 점수 (calcPlayerPower의 70% 가중치 대상) */
export const RATING_POINT: Record<Rating, number> = {
  S: 90,
  A: 75,
  B: 60,
  C: 45,
};

// ─────────────────────── 전력 점수 가중치 ───────────────────────
export const W_RATING = 0.7;
export const W_WIN = 0.2;
export const W_ATTENDANCE = 0.1;

/** 축소추정(shrinkage) 사전값 — 표본이 적은 신입의 승률/출석률을 중앙값(0.5) 쪽으로 당긴다 */
export const WIN_PRIOR_GAMES = 3;
export const ATT_PRIOR_MATCHES = 2;

// ─────────────────────── 비용 함수 ───────────────────────
export const POSITION_PENALTY_WEIGHT = 1.5;
export const GK_PENALTY = 10;

// ─────────────────────── 분할 알고리즘 종료 조건 ───────────────────────
export const TARGET_POWER_STD = 2.0;
export const MAX_SWAP_ITERATIONS = 200;

// ─────────────────────── 팀 수 판단 경계값 ───────────────────────
export const MIN_PLAYERS = 10;
export const THREE_TEAM_MIN = 15;
export const THREE_TEAM_MAX = 18;

// ─────────────────────── 통계 집계 ───────────────────────
export const STATS_WINDOW_MATCHES = 8;
export const MOM_MIN_VOTES_FOR_DISTRIBUTION = 5;
