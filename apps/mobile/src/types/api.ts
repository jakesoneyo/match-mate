/**
 * 서버 응답 형태(API.md 3~9장) — `apps/web/src/types/api.ts`와 동일 계약을 RN에서도
 * 손으로 옮겨 쓴다(응답 DTO는 서버가 Zod로 내보내지 않아 프론트마다 각자 선언해야 한다).
 * 이번 라운드 스코프(인증·대시보드·매치 상세)에 필요한 타입만 옮긴다.
 */
import type {
  CheckinSource,
  GameWinner,
  MatchStatus,
  MomStatus,
  Position,
  Rating,
  Role,
  Squad,
  VoteStatus,
} from "@match-mate/shared";

export interface UserBrief {
  id: string;
  email: string;
  name: string;
  role: Role;
  rating: Rating;
  position: Position;
}

export interface TeamBrief {
  id: string;
  name: string;
  isDemo: boolean;
}

/** 웹과 동일 계약 + 모바일 전용 `refreshToken`(X-Client-Type: mobile일 때만 서버가 채운다) */
export interface AuthPayload {
  accessToken: string;
  user: UserBrief;
  team: TeamBrief;
  refreshToken?: string;
}

export interface MeResponse {
  user: UserBrief;
  team: TeamBrief & { inviteCode: string | null };
  stats: { attendanceRate: number; momCountThisMonth: number };
}

export interface MatchCounts {
  going: number;
  notGoing: number;
  undecided: number;
  notVoted: number;
  guests: number;
  total: number;
}

export interface MatchListItem {
  id: string;
  kickoffAt: string;
  status: MatchStatus;
  venueName: string | null;
  counts: MatchCounts;
  myVote: VoteStatus | null;
  squadCount: number | null;
}

export interface AttendanceVoteRow {
  user: { id: string; name: string; position: Position; rating: Rating };
  status: VoteStatus;
  guestCount: number;
  updatedAt: string;
}

export interface MatchGuest {
  id: string;
  name: string;
  rating: Rating;
  position: Position;
  invitedBy: { id: string; name: string };
}

export interface AttendanceSection {
  counts: MatchCounts;
  votes: AttendanceVoteRow[];
  guests: MatchGuest[];
  myVote: { status: VoteStatus; guestCount: number } | null;
}

export interface CheckinItem {
  userId: string;
  checkedAt: string;
  isLate: boolean;
  source: CheckinSource;
}

export interface CheckinSection {
  checkedInCount: number;
  lateCount: number;
  myCheckedIn: boolean;
  items: CheckinItem[];
}

export interface SquadMember {
  kind: "USER" | "GUEST";
  id: string;
  name: string;
  position: Position;
  rating: Rating;
  power: number;
}

export interface SquadResult {
  squad: Squad;
  jersey: { label: string; colorHex: string };
  meanPower: number;
  needsTemporaryKeeper: boolean;
  members: SquadMember[];
}

export interface TeamSplitMetrics {
  powerStd: number;
  cost: number;
  iterations: number;
  converged: boolean;
  baselineStd?: number;
  improvementPct?: number;
}

export interface TeamSplitSection {
  teamsVersion: number;
  metrics: TeamSplitMetrics;
  squads: SquadResult[];
}

export interface BracketGame {
  gameNo: number;
  home: Squad;
  away: Squad;
  homeScore: number | null;
  awayScore: number | null;
  winner: GameWinner | null;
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

export interface BracketSection {
  games: BracketGame[];
  nextGame: { gameNo: number; home: Squad; away: Squad } | null;
  standings: BracketStanding[];
}

export interface MomResult {
  revealedAt: string;
  totalVotes: number;
  winners: Array<{ user: { id: string; name: string }; voteCount: number }>;
  distribution: Array<{
    user: { id: string; name: string };
    voteCount: number;
  }> | null;
}

export interface MomSection {
  status: MomStatus;
  votedCount: number;
  eligibleCount: number;
  iVoted: boolean;
  result: MomResult | null;
}

export interface MatchBoard {
  match: {
    id: string;
    kickoffAt: string;
    status: MatchStatus;
    venueName: string | null;
    lateGraceMinutes: number;
    teamsVersion: number;
    squadCount: number | null;
    momStatus: MomStatus;
  };
  attendance: AttendanceSection;
  checkin: CheckinSection;
  teamSplit: TeamSplitSection | null;
  bracket: BracketSection;
  mom: MomSection;
}

/** 표준화된 에러 응답 형태(API.md 2-1) */
export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: Array<{ path: string; message: string }>;
}
