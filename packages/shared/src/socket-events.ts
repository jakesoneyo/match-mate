/**
 * WebSocket 이벤트명 상수 + payload 타입. 서버(MatchGateway)와 클라이언트가 이 파일
 * 하나를 함께 import한다 — 이벤트명을 문자열 리터럴로 흩어 적지 않는다(API.md 13장).
 */
import type {
  CheckinSource,
  GameWinner,
  Position,
  Rating,
  Squad,
  VoteStatus,
} from "./types";

export const SOCKET_EVENTS = {
  // 클라이언트 → 서버 (룸 입/퇴장 전용, 쓰기는 전부 REST)
  MATCH_JOIN: "match:join",
  MATCH_LEAVE: "match:leave",
  // 서버 → 클라이언트
  ATTENDANCE_UPDATED: "attendance:updated",
  CHECKIN_UPDATED: "checkin:updated",
  TEAMS_ASSIGNED: "teams:assigned",
  BRACKET_UPDATED: "bracket:updated",
  MOM_PROGRESS: "mom:progress",
  MOM_REVEALED: "mom:revealed",
  // team:{teamId} 룸 브로드캐스트(F7, 매치 룸과 별개)
  CHAT_MESSAGE: "chat:message",
} as const;

// ─────────────────────── 클라이언트 → 서버 ───────────────────────

export interface MatchJoinPayload {
  matchId: string;
}

export interface MatchLeavePayload {
  matchId: string;
}

/** match:join의 ack 응답. 인가 실패 시 룸에 넣지 않고 ok:false만 돌려준다(SC-16) */
export interface MatchJoinAck {
  ok: boolean;
  error?: "NOT_FOUND";
}

// ─────────────────────── 서버 → 클라이언트 ───────────────────────

export interface AttendanceUpdatedPayload {
  matchId: string;
  counts: {
    going: number;
    notGoing: number;
    undecided: number;
    notVoted: number;
    guests: number;
    total: number;
  };
  changed: { userId: string; status: VoteStatus; guestCount: number } | null;
  guests: Array<{
    id: string;
    name: string;
    rating: Rating;
    position: Position;
  }>;
}

export interface CheckinUpdatedPayload {
  matchId: string;
  checkedInCount: number;
  lateCount: number;
  changed: {
    userId: string;
    checkedAt: string;
    isLate: boolean;
    source: CheckinSource;
    removed?: boolean;
  };
}

export interface TeamsAssignedSquadMember {
  kind: "USER" | "GUEST";
  id: string;
  name: string;
  position: Position;
  rating: Rating;
  power: number;
}

export interface TeamsAssignedSquad {
  squad: Squad;
  jersey: { label: string; colorHex: string };
  meanPower: number;
  needsTemporaryKeeper: boolean;
  members: TeamsAssignedSquadMember[];
}

/** 팀 나누기/수동 스왑 커밋 후 1회, 전체 스냅샷으로 브로드캐스트된다(부분 diff 아님) */
export interface TeamsAssignedPayload {
  matchId: string;
  teamsVersion: number;
  metrics: {
    powerStd: number;
    cost: number;
    iterations: number;
    converged: boolean;
    baselineStd?: number;
    improvementPct?: number;
  };
  squads: TeamsAssignedSquad[];
}

export interface BracketUpdatedGame {
  gameNo: number;
  home: Squad;
  away: Squad;
  homeScore: number | null;
  awayScore: number | null;
  winner: GameWinner | null;
  /** 과거 정정으로 조합이 어긋났지만 스코어는 보존된 행 — 관리자 확인 필요(F3-6) */
  needsReview: boolean;
}

export interface BracketStanding {
  squad: Squad;
  played: number;
  win: number;
  draw: number;
  loss: number;
  gf: number;
  ga: number;
  points: number;
}

/** 결과 입력·정정 커밋 후, 전체 스냅샷으로 브로드캐스트된다 */
export interface BracketUpdatedPayload {
  matchId: string;
  games: BracketUpdatedGame[];
  nextGame: { gameNo: number; home: Squad; away: Squad } | null;
  standings: BracketStanding[];
}

/** 대상 정보는 절대 담기지 않는다 — 투표 수만 공개한다(F4-4) */
export interface MomProgressPayload {
  matchId: string;
  votedCount: number;
  eligibleCount: number;
}

export interface MomRevealedPayload {
  matchId: string;
  revealedAt: string;
  totalVotes: number;
  winners: Array<{ user: { id: string; name: string }; voteCount: number }>;
  /** 총 투표 5건 미만이면 null(소표본 역추적 방지, NFR-P6) */
  distribution: Array<{
    user: { id: string; name: string };
    voteCount: number;
  }> | null;
}

/** F7 팀 채팅 — `team:{teamId}` 룸으로 저장 커밋 후에만 브로드캐스트된다(pingboard 원칙) */
export interface ChatMessagePayload {
  id: string;
  author: { id: string; name: string };
  content: string;
  createdAt: string;
}
