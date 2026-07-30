/**
 * MATCH MATE 도메인 전역에서 쓰이는 원시 타입 모음.
 * Prisma 스키마의 enum과 1:1 대응한다(DATA-MODEL.md 2장). DB·소켓·웹이 전부 이 타입을 공유한다.
 */

export type Role = "ADMIN" | "MEMBER";
export type Rating = "S" | "A" | "B" | "C";
export type Position = "PIVO" | "ALA" | "FIXO" | "GOLEIRO";
export type VoteStatus = "GOING" | "NOT_GOING" | "UNDECIDED";
export type CheckinSource = "SELF" | "ADMIN" | "GEOFENCE";
export type MatchStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELED";
export type MomStatus = "NOT_OPEN" | "OPEN" | "REVEALED" | "SKIPPED";
export type Squad = "A" | "B" | "C";
export type GameWinner = "A" | "B" | "C" | "DRAW";
export type FeedbackStatus = "NEW" | "IN_PROGRESS" | "DONE";

/** 배정 대상의 종류 — 정회원(USER)과 용병(GUEST)을 같은 파이프라인에서 다룬다(F2-6) */
export type PlayerKind = "USER" | "GUEST";

/**
 * `splitTeams()`에 전달되는 선수 1명. `power`는 `calcPlayerPower()`로 미리 계산되어
 * 들어온다 — 분할 알고리즘 자체는 레이팅·승률 원본을 모른다(계산과 배치의 관심사 분리).
 */
export interface SplitPlayer {
  id: string;
  kind: PlayerKind;
  name: string;
  rating: Rating;
  position: Position;
  power: number;
}

/** 스쿼드 하나에 배정된 선수 목록. 비용 함수·분할 알고리즘이 공용으로 쓰는 최소 단위 */
export interface SquadAssignment {
  squad: Squad;
  members: SplitPlayer[];
}
