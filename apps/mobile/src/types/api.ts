/**
 * 서버 응답 형태(API.md 3~11장) — `apps/web/src/types/api.ts`와 동일 계약을 RN에서도
 * 손으로 옮겨 쓴다(응답 DTO는 서버가 Zod로 내보내지 않아 프론트마다 각자 선언해야 한다).
 */
import type {
  CheckinSource,
  FeedbackStatus,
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

/** F3-7 — "+1 골" 태리의 득점자/도움자 한 명 */
export interface GoalPerson {
  kind: "USER" | "GUEST";
  id: string;
  name: string;
}

/** F3-7 — `GET .../goals` 항목. 새로고침 후 태리 UI를 복원하는 데 쓴다 */
export interface GameGoalItem {
  id: string;
  squad: Squad;
  scorer: GoalPerson;
  assist: GoalPerson | null;
  createdAt: string;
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

export interface MomRankingItem {
  rank: number;
  user: { id: string; name: string };
  momCount: number;
}

export interface AttendanceRankingItem {
  rank: number;
  user: { id: string; name: string };
  attended: number;
  opportunities: number;
  rate: number;
  lateCount: number;
}

/** F3-7 — 시즌 득점왕 랭킹 항목(`GET /rankings/goals`) */
export interface GoalRankingItem {
  rank: number;
  user: { id: string; name: string };
  goals: number;
  assists: number;
}

export interface FeedbackPost {
  id: string;
  title: string;
  content: string;
  status: FeedbackStatus;
  author: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

/** count 쿼리가 없다(DATA-MODEL 4-3) — 다음 페이지 존재 여부는 items.length === limit로 추정 */
export interface FeedbackListResponse {
  items: FeedbackPost[];
}

export interface ChatMessage {
  id: string;
  author: { id: string; name: string };
  content: string;
  createdAt: string;
}

/** GET /teams/me/chat 응답 — items는 오래된→최신 순 */
export interface ChatMessagePage {
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface JerseyBrief {
  squad: Squad;
  label: string;
  colorHex: string;
}

export interface TeamSettings {
  id: string;
  name: string;
  isDemo: boolean;
  regular: {
    weekday: number;
    time: string;
    venueName: string | null;
    venueAddress: string | null;
  } | null;
  timezone: string;
  lateGraceMinutes: number;
  monthlyDuesAmount: number;
  jerseys: JerseyBrief[];
  inviteCode: string | null;
}

export interface TeamMember {
  id: string;
  name: string;
  role: Role;
  rating: Rating;
  position: Position;
  duesOverrideAmount: number | null;
  recent: { attendanceRate: number; winRate: number; games: number };
  momCount: number;
}

/** F8 — 회비 장부 연도 그리드(`GET /teams/me/dues`) */
export interface DuesGridMember {
  user: { id: string; name: string };
  overrideAmount: number | null;
  payments: Record<string, { amount: number; paidAt: string } | null>;
  totalPaid: number;
}

export interface DuesGrid {
  year: number;
  monthlyAmount: number;
  members: DuesGridMember[];
}

/** F8-e — 출석 현황 그리드(`GET /rankings/attendance-grid`) */
export interface AttendanceGrid {
  matches: Array<{ id: string; kickoffAt: string }>;
  members: Array<{
    user: { id: string; name: string };
    checkedMatchIds: string[];
    total: number;
  }>;
}

/** 표준화된 에러 응답 형태(API.md 2-1) */
export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: Array<{ path: string; message: string }>;
}
