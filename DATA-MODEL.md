# MATCH MATE — DATA MODEL

> Prisma 7 + Neon Postgres(TCP 드라이버 어댑터 `@prisma/adapter-pg`). 테이블 12개.
> 설계의 두 축: **① 모든 팀 스코프 테이블에 `teamId`(물리 격리)**, **② MOM 투표만 의도적으로 유저와 끊는다(비식별화)**.

---

## 1. ERD

```mermaid
erDiagram
    TEAMS ||--o{ USERS : "소속"
    TEAMS ||--o{ MATCHES : "주최"
    TEAMS ||--o{ SQUAD_JERSEYS : "조끼 색"
    TEAMS ||--o{ FEEDBACK_POSTS : "피드백"
    TEAMS ||--o{ MOM_AWARDS : "랭킹 집계"
    USERS ||--o{ REFRESH_TOKENS : "세션"
    MATCHES ||--o{ ATTENDANCE_VOTES : "투표"
    MATCHES ||--o{ ATTENDANCE_CHECKS : "출석"
    MATCHES ||--o{ MATCH_GUESTS : "용병"
    MATCHES ||--o{ TEAM_ASSIGNMENTS : "팀 배정"
    MATCHES ||--o{ BRACKET_GAMES : "대진"
    MATCHES ||--o{ MOM_VOTES : "익명 투표"
    MATCHES ||--o{ MOM_AWARDS : "수상 확정"
    USERS ||--o{ ATTENDANCE_VOTES : ""
    USERS ||--o{ ATTENDANCE_CHECKS : ""
    USERS ||--o{ TEAM_ASSIGNMENTS : ""
    MATCH_GUESTS ||--o| TEAM_ASSIGNMENTS : "게스트 배정"
    USERS ||--o{ MOM_AWARDS : "수상"
    USERS ||--o{ FEEDBACK_POSTS : "작성"

    TEAMS {
        uuid id PK
        varchar name
        varchar invite_code UK
        boolean is_demo "데모 팀 격리 플래그"
        smallint regular_weekday "정기 요일 0-6"
        varchar regular_time "HH:mm (팀 타임존 기준)"
        varchar timezone "기본 Asia/Seoul"
        int late_grace_minutes
    }
    USERS {
        uuid id PK
        uuid team_id FK
        varchar email UK
        varchar password_hash
        varchar name
        varchar role "ADMIN | MEMBER"
        varchar rating "S | A | B | C"
        varchar position "PIVO|ALA|FIXO|GOLEIRO"
        timestamptz joined_at
    }
    MATCHES {
        uuid id PK
        uuid team_id FK
        timestamptz kickoff_at UK "team_id와 복합 UNIQUE"
        varchar status "SCHEDULED|LIVE|FINISHED|CANCELED"
        varchar venue_name
        varchar venue_address
        decimal venue_lat "Phase2 대비"
        decimal venue_lng "Phase2 대비"
        int venue_radius_m "Phase2 대비"
        int teams_version
        bigint split_seed
        int squad_count
        varchar mom_status "NOT_OPEN|OPEN|REVEALED|SKIPPED"
        timestamptz ended_at
    }
    ATTENDANCE_VOTES {
        uuid id PK
        uuid match_id FK
        uuid user_id FK
        varchar status "GOING|NOT_GOING|UNDECIDED"
        smallint guest_count
    }
    ATTENDANCE_CHECKS {
        uuid id PK
        uuid match_id FK
        uuid user_id FK
        timestamptz checked_at
        boolean is_late "판정 시점 규칙으로 확정 저장"
        varchar source "SELF|ADMIN"
        uuid checked_by_id FK "대리 체크한 관리자"
    }
    MATCH_GUESTS {
        uuid id PK
        uuid match_id FK
        uuid invited_by_id FK
        varchar name
        varchar rating
        varchar position
    }
    TEAM_ASSIGNMENTS {
        uuid id PK
        uuid match_id FK
        uuid user_id FK "nullable"
        uuid guest_id FK "nullable"
        varchar squad "A|B|C"
        varchar jersey_color_hex "당시 색 스냅샷"
        numeric power_snapshot "계산 근거 보존"
    }
    BRACKET_GAMES {
        uuid id PK
        uuid match_id FK
        int game_no
        varchar squad_home
        varchar squad_away
        int home_score
        int away_score
        varchar winner_squad "A|B|C|DRAW|null"
    }
    MOM_VOTES {
        uuid id PK
        uuid match_id FK
        char voter_hash "HMAC · 유저 FK 없음"
        uuid target_id FK
        timestamptz created_at
    }
    MOM_AWARDS {
        uuid id PK
        uuid match_id FK
        uuid team_id FK "랭킹 인덱스용 비정규화"
        uuid user_id FK
        int vote_count
        timestamptz awarded_at
    }
```

---

## 2. Prisma 스키마

> `prisma/schema.prisma`. Prisma 7이므로 **`datasource`에 `url`을 쓰지 않고** `prisma.config.ts`에서 지정한다.

```prisma
generator client {
  provider = "prisma-client"      // v7 기본 생성기(ESM 지원, Rust 엔진 없음)
  output   = "../src/generated/prisma"   // .gitignore 대상
}

datasource db {
  provider = "postgresql"
}

// ─────────────────────────── enums ───────────────────────────
enum Role        { ADMIN MEMBER }
enum Rating      { S A B C }
enum Position    { PIVO ALA FIXO GOLEIRO }
enum VoteStatus  { GOING NOT_GOING UNDECIDED }
enum CheckinSource { SELF ADMIN }   // GEOFENCE는 Phase 2 시작 시 값 추가로 확장(ARCHITECTURE 8-2)
enum MatchStatus { SCHEDULED LIVE FINISHED CANCELED }
enum MomStatus   { NOT_OPEN OPEN REVEALED SKIPPED }
enum Squad       { A B C }
enum GameWinner  { A B C DRAW }
enum FeedbackStatus { NEW IN_PROGRESS DONE }

// ─────────────────────────── team ───────────────────────────
model Team {
  id                String   @id @default(uuid()) @db.Uuid
  name              String   @db.VarChar(40)
  inviteCode        String   @unique @db.VarChar(12)
  /// 데모 팀 격리 플래그 — admin 계정은 isDemo=true 팀에만 속한다
  isDemo            Boolean  @default(false)

  // 정기 일정 (스케줄러가 이 값으로 매치를 미리 만든다)
  regularWeekday    Int?     @db.SmallInt      // 0=일 ~ 6=토
  regularTime       String?  @db.VarChar(5)    // "20:00" — timezone 기준 로컬 시각
  regularVenueName  String?  @db.VarChar(60)
  regularVenueAddr  String?  @db.VarChar(160)
  timezone          String   @default("Asia/Seoul") @db.VarChar(40)

  /// 지각 유예(분). 판정 결과는 체크 행에 확정 저장되므로 이 값을 바꿔도 과거는 불변
  lateGraceMinutes  Int      @default(5)

  /// F8 — 월 회비 기본액(원). 개인 예외는 User.duesOverrideAmount
  monthlyDuesAmount Int      @default(30000)

  createdAt         DateTime @default(now()) @db.Timestamptz(3)

  users         User[]
  matches       Match[]
  jerseys       SquadJersey[]
  feedbacks     FeedbackPost[]
  momAwards     MomAward[]
  chatMessages  ChatMessage[]
  duesPayments  DuesPayment[]

  @@map("teams")
}

model SquadJersey {
  id        String @id @default(uuid()) @db.Uuid
  teamId    String @db.Uuid
  squad     Squad
  label     String @db.VarChar(20)   // "주황"
  colorHex  String @db.VarChar(7)    // "#F97316"

  team Team @relation(fields: [teamId], references: [id], onDelete: Cascade)

  @@unique([teamId, squad])
  @@map("squad_jerseys")
}

// ─────────────────────────── user ───────────────────────────
model User {
  id           String   @id @default(uuid()) @db.Uuid
  teamId       String   @db.Uuid
  /// 데모 계정은 값이 'admin' — 이메일 형식 검증 예외는 로그인 스키마에만 존재
  email        String   @unique @db.VarChar(255)
  /// 소셜 로그인 전용 계정은 null(F6-6) — 이 경우 이메일/비밀번호 로그인 경로 자체가 없다(우회 아님)
  passwordHash String?  @db.VarChar(60)          // bcrypt cost 10
  name         String   @db.VarChar(30)
  role         Role     @default(MEMBER)
  /// 관리자가 부여하는 실력 등급 — 전력 산출의 70% 가중치
  rating       Rating   @default(B)
  position     Position @default(ALA)
  joinedAt     DateTime @default(now()) @db.Timestamptz(3)
  /// F8 — 개인별 회비 예외액(임원진 할인 등). null이면 Team.monthlyDuesAmount 적용
  duesOverrideAmount Int?

  team              Team               @relation(fields: [teamId], references: [id], onDelete: Cascade)
  refreshTokens     RefreshToken[]
  votes             AttendanceVote[]
  checks            AttendanceCheck[]  @relation("CheckOwner")
  checkedByMe       AttendanceCheck[]  @relation("CheckedBy")
  assignments       TeamAssignment[]
  invitedGuests     MatchGuest[]
  momTargeted       MomVote[]
  momAwards         MomAward[]
  feedbackPosts     FeedbackPost[]
  oauthAccounts     OAuthAccount[]
  chatMessages      ChatMessage[]
  duesPayments      DuesPayment[]

  @@index([teamId, role])
  @@index([teamId, position])
  @@map("users")
}

/// F8 — 월별 회비 납부 기록. 행 존재 = 납부, 체크 해제 시 행 삭제(별도 boolean 없음)
model DuesPayment {
  id        String   @id @default(uuid()) @db.Uuid
  teamId    String   @db.Uuid
  userId    String   @db.Uuid
  yearMonth String   @db.VarChar(7)   // "2026-08"
  amount    Int
  paidAt    DateTime @default(now()) @db.Timestamptz(3)

  team Team @relation(fields: [teamId], references: [id], onDelete: Cascade)
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([teamId, userId, yearMonth])
  @@index([teamId, yearMonth])
  @@map("dues_payments")
}

enum OAuthProvider {
  GOOGLE
  KAKAO
  NAVER
}

/// 소셜 로그인 연동(F6). User와 분리해 "한 유저가 여러 프로바이더를 나중에 추가로 연동"할 여지를 둔다
/// (지금 F6-5는 이메일 충돌 시 자동연동을 안 하지만, 테이블 구조 자체는 이미 이를 지원한다)
model OAuthAccount {
  id                String        @id @default(uuid()) @db.Uuid
  userId            String        @db.Uuid
  provider          OAuthProvider
  /// 프로바이더가 발급하는 사용자 고유 id(이메일 아님 — 이메일은 바뀔 수 있다)
  providerAccountId String        @db.VarChar(255)
  createdAt         DateTime      @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@unique([userId, provider])
  @@map("oauth_accounts")
}

model RefreshToken {
  id           String    @id @default(uuid()) @db.Uuid
  userId       String    @db.Uuid
  /// 원문이 아니라 sha256(token). DB가 유출돼도 토큰을 그대로 쓸 수 없다
  tokenHash    String    @unique @db.Char(64)
  /// 같은 로그인에서 파생된 토큰 계보. 재사용 탐지 시 이 단위로 전부 폐기한다
  familyId     String    @db.Uuid
  replacedById String?   @db.Uuid
  /// web | mobile(Phase 1.5, ARCHITECTURE 8-1) — mobile은 /auth/refresh 응답 바디에도 토큰을 받는다
  clientType   String    @default("web") @db.VarChar(10)
  expiresAt    DateTime  @db.Timestamptz(3)
  revokedAt    DateTime? @db.Timestamptz(3)
  createdAt    DateTime  @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, revokedAt])
  @@index([familyId])
  @@index([expiresAt])
  @@map("refresh_tokens")
}

// ─────────────────────────── match ───────────────────────────
model Match {
  id           String      @id @default(uuid()) @db.Uuid
  teamId       String      @db.Uuid
  kickoffAt    DateTime    @db.Timestamptz(3)
  status       MatchStatus @default(SCHEDULED)

  venueName    String?  @db.VarChar(60)
  venueAddress String?  @db.VarChar(160)
  // Phase 2 지오펜싱용 venueLat/venueLng/venueRadiusM은 그때 마이그레이션으로 추가(ARCHITECTURE 8-2) — 지금 만들지 않는다

  /// 팀 분할 결과 버전 — 소켓 이벤트에 실어 늦게 도착한 이벤트를 클라가 버릴 수 있게 한다
  teamsVersion Int      @default(0)
  /// 분할·오프닝추첨에 쓴 시드. 저장해 두면 "그때 그 결과"를 언제든 재현할 수 있다
  splitSeed    BigInt?
  squadCount   Int?
  bracketSeed  BigInt?

  momStatus      MomStatus @default(NOT_OPEN)
  momRevealedAt  DateTime? @db.Timestamptz(3)
  endedAt        DateTime? @db.Timestamptz(3)

  createdAt DateTime @default(now()) @db.Timestamptz(3)

  team        Team              @relation(fields: [teamId], references: [id], onDelete: Cascade)
  votes       AttendanceVote[]
  checks      AttendanceCheck[]
  guests      MatchGuest[]
  assignments TeamAssignment[]
  games       BracketGame[]
  momVotes    MomVote[]
  momAwards   MomAward[]

  /// 정기 매치 스케줄러가 하루에 몇 번 돌아도 중복 생성되지 않게 하는 최종 방어선(SC-20)
  @@unique([teamId, kickoffAt])
  @@index([teamId, kickoffAt(sort: Desc)])
  @@index([momStatus, endedAt])
  @@map("matches")
}

// ─────────────────────── attendance ───────────────────────
model AttendanceVote {
  id         String     @id @default(uuid()) @db.Uuid
  matchId    String     @db.Uuid
  userId     String     @db.Uuid
  status     VoteStatus
  /// 동반 용병 수(0~3). 이 값에 맞춰 MatchGuest 행이 동기화된다
  guestCount Int        @default(0) @db.SmallInt
  updatedAt  DateTime   @updatedAt @db.Timestamptz(3)

  match Match @relation(fields: [matchId], references: [id], onDelete: Cascade)
  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([matchId, userId])
  @@index([matchId, status])
  @@map("attendance_votes")
}

model AttendanceCheck {
  id          String        @id @default(uuid()) @db.Uuid
  matchId     String        @db.Uuid
  userId      String        @db.Uuid
  checkedAt   DateTime      @default(now()) @db.Timestamptz(3)
  /// 판정 당시 team.lateGraceMinutes 기준으로 확정한 사실. 규칙이 바뀌어도 과거는 흔들리지 않는다
  isLate      Boolean       @default(false)
  source      CheckinSource @default(SELF)
  checkedById String?       @db.Uuid          // ADMIN 대리 체크 시 누가 눌렀는지

  match     Match @relation(fields: [matchId], references: [id], onDelete: Cascade)
  user      User  @relation("CheckOwner", fields: [userId], references: [id], onDelete: Cascade)
  checkedBy User? @relation("CheckedBy", fields: [checkedById], references: [id], onDelete: SetNull)

  @@unique([matchId, userId])
  @@index([userId, matchId])
  @@map("attendance_checks")
}

model MatchGuest {
  id          String   @id @default(uuid()) @db.Uuid
  matchId     String   @db.Uuid
  invitedById String   @db.Uuid
  name        String   @default("게스트") @db.VarChar(30)
  /// 이력이 없으므로 기본 B/ALA로 시작하고 관리자가 조정한다
  rating      Rating   @default(B)
  position    Position @default(ALA)
  createdAt   DateTime @default(now()) @db.Timestamptz(3)

  match      Match           @relation(fields: [matchId], references: [id], onDelete: Cascade)
  invitedBy  User            @relation(fields: [invitedById], references: [id], onDelete: Cascade)
  assignment TeamAssignment?

  @@index([matchId])
  @@map("match_guests")
}

// ─────────────────────── team split ───────────────────────
model TeamAssignment {
  id             String  @id @default(uuid()) @db.Uuid
  matchId        String  @db.Uuid
  /// userId와 guestId 중 정확히 하나만 채워진다(DB CHECK 제약으로 강제 — 5-2 참고)
  userId         String? @db.Uuid
  guestId        String? @db.Uuid @unique
  squad          Squad
  jerseyColorHex String  @db.VarChar(7)
  /// 계산 근거 보존 — "왜 이 팀인가"를 화면에서 설명하고, 사후 검증도 가능하게 한다
  powerSnapshot  Decimal @db.Decimal(6, 2)

  match Match       @relation(fields: [matchId], references: [id], onDelete: Cascade)
  user  User?       @relation(fields: [userId], references: [id], onDelete: Cascade)
  guest MatchGuest? @relation(fields: [guestId], references: [id], onDelete: Cascade)

  @@unique([matchId, userId])
  @@index([matchId, squad])
  @@index([userId, matchId])   // 승률 배치 집계용
  @@map("team_assignments")
}

// ───────────────────────── bracket ─────────────────────────
model BracketGame {
  id         String      @id @default(uuid()) @db.Uuid
  matchId    String      @db.Uuid
  gameNo     Int
  squadHome  Squad
  squadAway  Squad
  homeScore  Int?
  awayScore  Int?
  /// null = 아직 안 치른 경기. DRAW 포함(무승부는 '원정이 패자' 룰로 다음 대진이 결정된다)
  winnerSquad GameWinner?
  playedAt   DateTime?   @db.Timestamptz(3)
  /// 과거 경기 정정 재계산으로 이 경기의 팀 조합(squadHome/Away)이 원래 기록과 달라졌을 때 true(SPEC F3-6).
  /// 스코어는 자동 재배정하지 않고 관리자 재확인을 기다린다
  needsReview Boolean    @default(false)

  match Match @relation(fields: [matchId], references: [id], onDelete: Cascade)

  @@unique([matchId, gameNo])
  @@index([matchId])
  @@map("bracket_games")
}

// ─────────────────────────── MOM ───────────────────────────
/// ⭐ 투표자와 유저를 의도적으로 끊는다.
///  - userId 컬럼도, User FK도 존재하지 않는다
///  - voterHash = HMAC-SHA256(MOM_VOTE_SECRET, `${matchId}:${userId}`)
///  - matchId를 해시 입력에 넣으므로 매치마다 다른 해시 → 매치 간 투표 패턴 연결 불가
model MomVote {
  id        String   @id @default(uuid()) @db.Uuid
  matchId   String   @db.Uuid
  voterHash String   @db.Char(64)
  targetId  String   @db.Uuid
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  match  Match @relation(fields: [matchId], references: [id], onDelete: Cascade)
  target User  @relation(fields: [targetId], references: [id], onDelete: Cascade)

  /// 비식별 상태에서도 1인 1표를 DB가 보장한다(SC-12)
  @@unique([matchId, voterHash])
  @@index([matchId, targetId])
  @@map("mom_votes")
}

/// 개봉 시점에 확정 저장되는 수상 기록. 랭킹은 votes가 아니라 이 테이블만 읽는다
model MomAward {
  id        String   @id @default(uuid()) @db.Uuid
  matchId   String   @db.Uuid
  /// 랭킹 쿼리에서 matches 조인을 없애기 위한 의도적 비정규화(6-3 참고)
  teamId    String   @db.Uuid
  userId    String   @db.Uuid
  voteCount Int
  awardedAt DateTime @db.Timestamptz(3)

  match Match @relation(fields: [matchId], references: [id], onDelete: Cascade)
  team  Team  @relation(fields: [teamId], references: [id], onDelete: Cascade)
  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([matchId, userId])
  @@index([teamId, awardedAt(sort: Desc)])
  @@index([userId])
  @@map("mom_awards")
}

// ───────────────────────── feedback ─────────────────────────
/// 팀내 건의함(SPEC F5-1~3). 조회는 팀원 전체(role 무관) 허용, status 변경만 해당 팀 role=ADMIN으로 제한 —
/// 스키마 자체에는 조회 제한이 없고 서비스 레이어의 인가 로직에서 건다
model FeedbackPost {
  id        String         @id @default(uuid()) @db.Uuid
  teamId    String         @db.Uuid
  authorId  String         @db.Uuid
  title     String         @db.VarChar(120)
  content   String         @db.Text
  status    FeedbackStatus @default(NEW)
  createdAt DateTime       @default(now()) @db.Timestamptz(3)
  updatedAt DateTime       @updatedAt @db.Timestamptz(3)

  team   Team @relation(fields: [teamId], references: [id], onDelete: Cascade)
  author User @relation(fields: [authorId], references: [id], onDelete: Cascade)

  @@index([teamId, status, createdAt(sort: Desc)])
  @@map("feedback_posts")
}

/// 개발자 전용 앱 피드백(SPEC F5-4). FeedbackPost와 의도적으로 분리된 테이블 —
/// teamId는 개발자가 보는 맥락 정보일 뿐 접근 제어에 쓰이지 않는다(NFR-P 팀 격리 대상 아님).
/// 쓰기 전용: Phase 1은 조회 API/화면을 만들지 않고 개발자가 DB를 직접 확인한다
model AppFeedback {
  id        String   @id @default(uuid()) @db.Uuid
  userId    String   @db.Uuid
  teamId    String   @db.Uuid
  content   String   @db.Text
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  team Team @relation(fields: [teamId], references: [id], onDelete: Cascade)

  @@index([createdAt(sort: Desc)])
  @@map("app_feedback")
}

// ─────────────────────────── chat (F7) ───────────────────────────
/// 팀당 채팅방 1개(단톡방 은유). 수정·삭제 없음(YAGNI, F7-5) — 커서 페이지네이션은
/// (teamId, createdAt) 인덱스로 처리한다
model ChatMessage {
  id        String   @id @default(uuid()) @db.Uuid
  teamId    String   @db.Uuid
  authorId  String   @db.Uuid
  content   String   @db.VarChar(2000)
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  team   Team @relation(fields: [teamId], references: [id], onDelete: Cascade)
  author User @relation(fields: [authorId], references: [id], onDelete: Cascade)

  @@index([teamId, createdAt(sort: Desc)])
  @@map("chat_messages")
}
```

---

## 3. 도메인 규칙 (스키마가 말하지 않는 것)

| 규칙                                                                                    | 강제 위치                               |
| --------------------------------------------------------------------------------------- | --------------------------------------- |
| 매치 참석 확정 인원 = `GOING` 투표자 + 해당 매치의 `MatchGuest` 전원 − 관리자 제외 목록 | 서비스 (`TeamSplitService`)             |
| `AttendanceVote.guestCount`를 바꾸면 `MatchGuest` 행 수가 그 값에 맞춰 생성/삭제된다    | 서비스 (같은 트랜잭션)                  |
| `isLate = checkedAt > kickoffAt + lateGraceMinutes` — **체크 시점에 1회 계산 후 저장**  | 서비스 (`AttendanceService`)            |
| MOM 투표 자격 = 해당 매치 `AttendanceCheck` 존재 + 본인 아님 + 대상도 출석자            | 서비스 (`MomService`)                   |
| 매치 상태가 `FINISHED`가 되는 순간 `momStatus = OPEN`, `endedAt = now()`                | 서비스 (상태 전이)                      |
| 팀 나누기는 `status ∈ {SCHEDULED, LIVE}` 에서만 가능                                    | 서비스                                  |
| 대진은 `squadCount = 3`이면 로테이션 룰북, `2`면 `A vs B` 반복                          | `packages/shared/bracket`               |
| 1인 1표                                                                                 | **DB** `@@unique([matchId, voterHash])` |
| 정기 매치 중복 생성 금지                                                                | **DB** `@@unique([teamId, kickoffAt])`  |
| 한 사람이 한 매치에서 두 스쿼드에 배정 금지                                             | **DB** `@@unique([matchId, userId])`    |
| 배정 행은 유저 배정이거나 게스트 배정이거나 **둘 중 하나**                              | **DB** CHECK 제약 (5-2)                 |

> 원칙: **동시성이 개입할 수 있는 규칙은 앱이 아니라 DB 제약으로 강제한다.**
> 앱에서 "먼저 조회 후 없으면 삽입"은 동시 요청 두 건이면 뚫린다. 제약 위반(`23505`)을 잡아 409/멱등 처리로 변환한다.

---

## 4. 인덱스 설계

| #   | 인덱스                                             | 대상 쿼리                        | 근거                                                                                                 |
| --- | -------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| I1  | `teams(invite_code)` UNIQUE                        | 초대코드로 가입                  | UNIQUE가 인덱스를 겸함. 코드 충돌의 최종 방어선                                                      |
| I2  | `users(email)` UNIQUE                              | 로그인 · 중복 가입 방지          | 동시 가입 요청은 앱 사전 조회로 못 막는다 → `23505` → 409 변환                                       |
| I3  | `users(team_id, role)`                             | 팀 멤버 목록, 관리자 조회        | 모든 멤버 조회가 `teamId` 등호로 시작한다(격리 규약)                                                 |
| I4  | `users(team_id, position)`                         | 팀 분할 시 GK 선별               | GK만 뽑는 쿼리가 인덱스만으로 끝난다                                                                 |
| I5  | **`matches(team_id, kickoff_at)` UNIQUE**          | 정기 매치 멱등 생성              | 스케줄러가 중복 생성해도 DB가 막는다(SC-20). `skipDuplicates`와 짝                                   |
| I6  | `matches(team_id, kickoff_at DESC)`                | 매치 목록·대시보드               | 등호(team_id) → 정렬(kickoff_at) 순서. 정렬 단계 자체가 사라진다                                     |
| I7  | **`matches(mom_status, ended_at)`**                | **MOM 개봉 스케줄러(매 1분)**    | 4-1 상세                                                                                             |
| I8  | `attendance_votes(match_id, user_id)` UNIQUE       | 내 투표 upsert                   | `upsert`의 대상 제약                                                                                 |
| I9  | `attendance_votes(match_id, status)`               | 참석/불참/미정 집계              | `GROUP BY status`가 인덱스 스캔으로 끝난다                                                           |
| I10 | `attendance_checks(match_id, user_id)` UNIQUE      | 중복 체크인 방지·멱등            | 두 번 눌러도 같은 결과                                                                               |
| I11 | **`attendance_checks(user_id, match_id)`**         | **출석률 배치 집계**             | 선행 컬럼이 `user_id` — `WHERE user_id IN (...)`가 뜨거운 쿼리라 I10과 **컬럼 순서가 반대**여야 한다 |
| I12 | `team_assignments(match_id, squad)`                | 스쿼드별 명단                    | 매치 보드 렌더링                                                                                     |
| I13 | **`team_assignments(user_id, match_id)`**          | **승률 배치 집계**               | I11과 같은 이유. `user_id` 선행이어야 18명 IN 조회가 인덱스를 탄다                                   |
| I14 | `bracket_games(match_id, game_no)` UNIQUE          | 대진 재생성(정정) 시 upsert/삭제 | 경기 번호 중복 방지                                                                                  |
| I15 | **`mom_votes(match_id, voter_hash)` UNIQUE**       | **1인 1표(SC-12)**               | 비식별 상태에서 중복 방지를 하는 유일한 수단                                                         |
| I16 | `mom_votes(match_id, target_id)`                   | 개봉 시 득표 집계                | `GROUP BY target_id`                                                                                 |
| I17 | **`mom_awards(team_id, awarded_at DESC)`**         | **월간 MOM 랭킹**                | 4-2 상세                                                                                             |
| I18 | `feedback_posts(team_id, status, created_at DESC)` | 피드백 목록(상태 필터 + 최신순)  | 등호 2개 → 정렬 1개. 상태 필터가 없어도 선행 컬럼만으로 여전히 유효                                  |
| I19 | `refresh_tokens(token_hash)` UNIQUE                | refresh 검증                     | 요청마다 1회 조회되는 뜨거운 경로                                                                    |
| I20 | `refresh_tokens(family_id)`                        | 재사용 탐지 시 패밀리 일괄 폐기  | `UPDATE ... WHERE family_id = ?`                                                                     |

### 4-1. I7 — 여기서는 **부분 인덱스**가 정답이다 (pingboard와 반대 판단)

MOM 개봉 스케줄러는 **1분마다** 이 쿼리를 던진다.

```sql
SELECT id FROM matches
 WHERE mom_status = 'OPEN' AND ended_at <= now() - interval '30 minutes';
```

`mom_status = 'OPEN'`인 행은 **동시에 많아야 팀 수만큼**이고, 나머지 99.9%는 `NOT_OPEN`이나 `REVEALED`다.

```sql
CREATE INDEX matches_mom_open_idx ON matches (ended_at) WHERE mom_status = 'OPEN';
```

pingboard에서는 부분 인덱스를 **거절**했다 — 미읽음/전체 두 쿼리를 인덱스 하나로 커버하는 게 이득이었기 때문이다.
여기서는 조건이 다르다: **① 이 쿼리는 다른 형태로 재사용되지 않고(스케줄러 전용), ② 1분마다 반복되며, ③ 대상 집합이 극단적으로 작다.**
같은 기법을 상황에 따라 채택/거절하는 판단 근거가 있다는 것 자체가 면접 답변이다.
(Prisma는 부분 인덱스를 스키마 문법으로 표현하지 못하므로 **마이그레이션 SQL에 직접 추가**한다 — 5-1 참고.)

### 4-2. I17 — 랭킹 쿼리와 비정규화

```sql
-- 이번 달 MOM 랭킹
SELECT user_id, count(*) AS mom_count
  FROM mom_awards
 WHERE team_id = $1 AND awarded_at >= $2 AND awarded_at < $3
 GROUP BY user_id ORDER BY mom_count DESC;
```

`mom_awards`에 `team_id`가 없다면 매번 `matches`와 조인해야 한다. 랭킹은 대시보드에서 자주 호출되고, 수상 기록은 **한 번 쓰이고 절대 바뀌지 않는 불변 사실**이라 비정규화의 고전적 안전 케이스다(갱신 이상이 발생할 수 없다).

### 4-3. N+1 방지 (설계 시점에 못 박는다)

| 화면/작업        | 순진한 구현의 N+1                                         | MATCH MATE 구현                                                                                                   |
| ---------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **매치 보드**    | 투표 18 + 출석 18 + 배정 18 + 각 유저 조회 = **70+ 쿼리** | `board` 1엔드포인트에서 `findMany` 5회(votes/checks/guests/assignments/games) + match 1회 = **6쿼리 고정**(SC-21) |
| **팀 분할 통계** | 선수 1명당 승률 1 + 출석률 1 = **36쿼리**                 | `PlayerStatsRepository` **2쿼리**(6-2의 집계 SQL)                                                                 |
| 매치 목록        | 매치 20개 → 각각 인원 카운트 20회 = **21쿼리**            | `groupBy(matchId)` 1회로 카운트를 한 번에 → **2쿼리**                                                             |
| 랭킹             | 유저별 count 30회                                         | `groupBy(userId)` 1회 + 유저 정보 `findMany(where: id in [...])` 1회 = **2쿼리**                                  |
| 피드백 목록      | 글 20개 → 작성자 20회                                     | `include: { author: { select: { id, name } } }` → **1쿼리**                                                       |

- Prisma의 `include`는 관계당 별도 쿼리를 낼 수 있다. **관계 개수는 고정, 행 수와 무관**하다는 점이 핵심이며, 목록에서 관계를 중첩해 늘리지 않는다.
- 응답에는 `select`로 필요한 컬럼만 담는다 — 보드 응답에 `passwordHash`나 긴 텍스트가 섞여 나가지 않게 한다.
- 개발 환경에서 Prisma `log: ['query']`를 켜고 **보드 화면 쿼리 수를 실제로 세어 README에 적는다**(주장이 아니라 증거).

### 4-4. 정규화 판단

3NF를 지키되 **비정규화 3건은 의도적으로 채택**, 2건은 거절했다.

| 채택                                                  | 이유                                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `mom_awards.team_id`                                  | 랭킹 핫패스에서 조인 제거. 불변 사실이라 갱신 이상 없음                                          |
| `attendance_checks.is_late`                           | **판정 시점 규칙에 따른 사실**. 유예 시간 설정을 바꿔도 과거 기록이 바뀌면 안 된다(Phase 2 벌금) |
| `team_assignments.power_snapshot`, `jersey_color_hex` | "왜 이 팀인가"를 나중에도 설명할 수 있어야 한다. 레이팅·조끼색이 바뀌어도 그날의 근거는 고정     |

| 거절                                           | 이유                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `users.win_rate` / `attendance_rate` 캐시 컬럼 | 매 경기 갱신해야 하고 동시성에서 어긋난다. 집계 쿼리 2회로 충분(팀 인원 30명 규모). 스케일아웃 시 롤업 테이블이 정답 |
| `matches.attendee_count` 캐시                  | 투표가 바뀔 때마다 갱신 필요 → 카운터 경합. `GROUP BY` + I9로 충분                                                   |

---

## 5. 마이그레이션 전략

### 5-1. 원칙: 초기 스키마부터 마이그레이션 파일로

newGym에서 "마이그레이션이 초기 스키마를 전제하지 못해 빈 DB에서 실패 → `synchronize`로 때움" 사고가 있었다.
여기서는 **빈 DB에 `prisma migrate deploy` 한 번이면 완성**되도록 처음부터 마이그레이션으로 만든다.

```
prisma/migrations/
  20260729000000_init/migration.sql          # 테이블 12개 + enum 10개 + I1~I20
  20260729000100_partial_and_check/migration.sql   # ⭐ Prisma 문법으로 표현 못 하는 것들
```

두 번째 마이그레이션에 들어가는 **수기 SQL**(Prisma 스키마로 표현 불가):

```sql
-- ① MOM 개봉 스케줄러 전용 부분 인덱스 (4-1)
CREATE INDEX matches_mom_open_idx ON matches (ended_at) WHERE mom_status = 'OPEN';

-- ② 배정 행은 유저 배정이거나 게스트 배정이거나 — 둘 다이거나 둘 다 아닌 행을 DB가 거부
ALTER TABLE team_assignments
  ADD CONSTRAINT team_assignments_user_xor_guest
  CHECK ((user_id IS NULL) <> (guest_id IS NULL));

-- ③ 용병 인원 상한 (앱 검증과 이중화)
ALTER TABLE attendance_votes
  ADD CONSTRAINT attendance_votes_guest_count_range CHECK (guest_count BETWEEN 0 AND 3);
```

- **생성된 마이그레이션 SQL은 반드시 사람이 열어 확인한다.** 예기치 않은 `DROP`이 섞이는 경우가 있다.
- 배포 시 **컨테이너 기동에서 자동 실행하지 않는다.** `prisma migrate deploy`를 별도 릴리스 커맨드로 실행해 롤백 가능한 상태를 유지한다.
- 개발 중 스키마 변경은 `prisma migrate dev --name <설명>`, 운영 반영은 `migrate deploy`. `db push`는 쓰지 않는다.

### 5-2. Prisma 7 접속 설정

```ts
// prisma.config.ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"), // Neon pooled (앱 런타임)
    directUrl: env("DIRECT_URL"), // Neon direct (마이그레이션)
  },
});
```

```ts
// src/prisma/prisma.service.ts (요지)
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
const prisma = new PrismaClient({ adapter });
```

- **Prisma 7은 드라이버 어댑터가 필수**다(`@prisma/adapter-pg` + `pg`). TCP 드라이버이므로 linkstash-ai에서 겪은 **서버리스 HTTP 드라이버의 인터랙티브 트랜잭션 끊김은 해당 없다** — `$transaction`을 정상적으로 쓴다.
- 마이그레이션은 PgBouncer(pooled)에서 실패할 수 있어 **`DIRECT_URL`(direct 엔드포인트)** 을 별도로 둔다. Neon SSL은 커넥션 문자열의 `sslmode=require`로 처리한다.
- 커넥션 풀 `max: 5` — Neon 무료 티어 + Render 단일 인스턴스 기준.

### 5-3. 트랜잭션 경계 (반드시 지킬 4곳)

| 작업                | 한 트랜잭션에 묶이는 것                                                                                    | 커밋 후에 하는 것           |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------- |
| 참석 투표 저장      | `AttendanceVote` upsert + `MatchGuest` 행 수 동기화(생성/삭제)                                             | `attendance:updated` emit   |
| 팀 나누기           | 기존 `TeamAssignment` **전량 삭제** → 새 배정 `createMany` → `Match.teamsVersion++`·`splitSeed` 저장       | `teams:assigned` emit (1회) |
| 대진 결과 입력/정정 | 해당 `BracketGame` 결과 갱신 + **`gameNo`가 더 큰 행 전부 삭제** → 재생성분 `createMany`                   | `bracket:updated` emit      |
| MOM 개봉            | 조건부 `UPDATE matches SET mom_status='REVEALED' ... WHERE mom_status='OPEN'` → 1행일 때만 `MomAward` 생성 | `mom:revealed` emit (1회)   |

- **팀 나누기와 대진 재생성은 "지우고 다시 쓴다".** 부분 갱신으로 짜면 정합성 케이스가 폭발한다. 계산이 순수 함수라 재생성이 항상 안전하다.
- **emit은 반드시 커밋 밖.** 롤백된 결과를 화면에 띄우지 않는다.

### 5-4. 시드 (`scripts/seed-admin.ts`) — 멱등 ⭐

CLAUDE.md 데모 계정 규약 + **실사용 데이터 격리 원칙**을 동시에 지킨다.

1. `email = 'admin'` 유저가 이미 있으면 **전부 스킵**하고 종료(멱등).
2. **데모 팀 생성**: `Team { name: 'MATCH MATE 데모팀', inviteCode: 'DEMO0000', isDemo: true, regularWeekday: 6, regularTime: '20:00' }`
   - 실제 팀은 별도 초대코드로 따로 만들어지며 **데모 팀과 행 단위로 완전히 분리**된다. 데모 계정이 실팀 데이터에 도달할 쿼리 경로가 없다(SPEC NFR-P).
3. **admin 계정**: `email: 'admin'`, `name: '데모관리자'`, `role: ADMIN`, `rating: A`, `position: PIVO`, `passwordHash: bcrypt('admin', 10)`
   - **비밀번호는 정상 해시·정상 비교 경로를 그대로 탄다.** 로그인 우회나 인증 없는 관리자 생성 엔드포인트는 만들지 않는다.
   - 이메일 형식 예외는 **로그인 스키마에서 `email === 'admin'` 리터럴 한 값에만**. 회원가입/프로필 수정에는 절대 적용하지 않는다.
4. **가짜 팀원 17명**: 가명(`데모01`…)·레이팅 S/A/B/C 분포·포지션 분포(GOLEIRO 3명 포함). 실제 팀원 이름은 **한 명도 들어가지 않는다.**
5. **조끼 색 3개**: A 주황 `#F97316` / B 검정 `#111827` / C 형광 `#A3E635`
6. **샘플 매치 3개**로 빈 화면을 없앤다.
   - **지난 매치(FINISHED)**: 18명 참석 + 출석 체크 완료 + **3팀 분할 결과** + **대진 6경기 결과 입력 완료** + **MOM 개봉 완료**(`MomAward` 1건) → 로그인 직후 완성된 화면이 보인다
   - **오늘/다가오는 매치(SCHEDULED)**: 투표가 일부만 찬 상태(참석 11·불참 3·미정 4·미투표 몇 명) → 투표·미투표자 패널이 살아 있는 상태로 보인다
   - **다음 주 매치(SCHEDULED)**: 투표 0건 → 빈 상태 UI도 확인 가능
7. **피드백 3건**: `NEW` / `IN_PROGRESS` / `DONE` 각 1건
8. 실행: `pnpm --filter api seed`. **CI에서는 실행하지 않는다**(운영 DB 오염 방지).
9. `--reset` 플래그: **데모 팀에 한해서만** 데이터를 지우고 다시 심는다. 여러 면접관이 동시에 만지작거려도 복구할 수 있게 하되, `isDemo = true` 조건이 쿼리에 물리적으로 들어가 실제 팀은 절대 지워지지 않는다.

---

## 6. 핵심 쿼리 (구현 시 이 형태를 유지한다)

### 6-1. 매치 보드 스냅샷 — 쿼리 6개 고정

```ts
const [match, votes, checks, guests, assignments, games] =
  await this.prisma.$transaction([
    this.prisma.match.findFirst({ where: { id, teamId } }), // 팀 격리
    this.prisma.attendanceVote.findMany({
      where: { matchId: id },
      include: { user: { select: USER_BRIEF } },
    }),
    this.prisma.attendanceCheck.findMany({ where: { matchId: id } }),
    this.prisma.matchGuest.findMany({ where: { matchId: id } }),
    this.prisma.teamAssignment.findMany({ where: { matchId: id } }),
    this.prisma.bracketGame.findMany({
      where: { matchId: id },
      orderBy: { gameNo: "asc" },
    }),
  ]);
```

인원이 6명이든 18명이든 **항상 6쿼리**. 카운트·순위·다음 경기는 서버 메모리에서 `packages/shared` 순수 함수로 계산한다(SC-21).

### 6-2. 승률·출석률 배치 집계 — 쿼리 2개 (N+1 킬러) ⭐

```sql
-- (a) 최근 N경기 승률: 배정된 스쿼드가 그 매치의 각 게임에서 이겼는지로 계산
WITH recent AS (
  SELECT id FROM matches
   WHERE team_id = $1 AND status = 'FINISHED'
   ORDER BY kickoff_at DESC LIMIT $2          -- 윈도우(기본 8경기)
)
SELECT ta.user_id,
       count(*) FILTER (WHERE bg.winner_squad = ta.squad)               AS wins,
       count(*)                                                         AS games
  FROM team_assignments ta
  JOIN recent r        ON r.id = ta.match_id
  JOIN bracket_games bg ON bg.match_id = ta.match_id
                       AND (bg.squad_home = ta.squad OR bg.squad_away = ta.squad)
                       AND bg.winner_squad IS NOT NULL
 WHERE ta.user_id = ANY($3)                    -- 18명을 한 번에
 GROUP BY ta.user_id;

-- (b) 출석률: 같은 윈도우의 매치 수 대비 체크인 수
WITH recent AS ( ... 위와 동일 ... )
SELECT u.id AS user_id,
       count(ac.id)                        AS attended,
       (SELECT count(*) FROM recent)       AS opportunities
  FROM users u
  LEFT JOIN attendance_checks ac ON ac.user_id = u.id AND ac.match_id IN (SELECT id FROM recent)
 WHERE u.id = ANY($3)
 GROUP BY u.id;
```

- `ANY($3)`로 **18명을 한 번에** 조회한다. 인덱스 I13(`team_assignments(user_id, match_id)`)·I11(`attendance_checks(user_id, match_id)`)이 정확히 이 형태를 위해 존재한다.
- 결과는 `Map<userId, { wins, games, attended, opportunities }>`로 만들어 순수 함수 `calcPlayerPower`에 넘긴다. **알고리즘은 SQL을 모른다.**
- Prisma에서는 `$queryRaw`(타입 지정)로 실행한다. 이 두 쿼리는 집계 형태가 특수해서 쿼리 빌더로 표현하는 것보다 raw가 명확하다 — 대신 **입력은 파라미터 바인딩만** 쓴다(문자열 결합 금지).

### 6-3. MOM 득표 집계 (개봉 시 1회)

```ts
const tally = await tx.momVote.groupBy({
  by: ["targetId"],
  where: { matchId },
  _count: { _all: true },
  orderBy: { _count: { targetId: "desc" } },
});
```

동점이면 **공동 수상**으로 `MomAward`를 복수 생성한다(임의 tie-break로 한 명을 고르지 않는다 — 익명 투표에서 임의 선택은 납득되지 않는다).

---

## 7. 확장 경로 (Phase 2에서 스키마를 다시 뜯지 않기 위한 메모)

| 확장               | 지금 해 둔 것                                                 | 그때 추가할 것                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 지오펜싱 자동 출석 | 없음(YAGNI로 지금은 컬럼·enum 값을 미리 만들지 않음)          | `Match.venueLat/Lng/RadiusM` 컬럼 + `CheckinSource.GEOFENCE` 값 추가 마이그레이션 + 서버 좌표 재검증 로직. 체크인 엔드포인트는 이미 하나로 수렴돼 있어 분기만 늘면 된다 |
| 카카오 로컬 API    | `Match.venueAddress` 입력 경로                                | 주소→좌표 변환 서비스 + 결과를 위 컬럼에 캐시                                                                                                                           |
| 회비 장부 A        | —                                                             | `DuesPayment(teamId, userId, yearMonth, amount, paidAt)` 1테이블                                                                                                        |
| 회비 장부 B/C      | `AttendanceCheck.isLate`가 **당시 규칙 기준으로 확정 저장**됨 | `DuesLedger(teamId, userId, matchId, kind, amount)` 원장 + 집계                                                                                                         |
| Push 알림          | —                                                             | `User.pushToken` 컬럼 1개                                                                                                                                               |
| 다중 팀 소속       | `User.teamId` 단일                                            | `TeamMember(userId, teamId, role)` 조인 테이블로 승격 → 기존 `teamId`는 백필 후 제거. JWT의 `teamId`는 "현재 선택 팀"으로 의미 전환                                     |
| 자동 레이팅(Elo)   | `TeamAssignment.powerSnapshot`으로 그날의 전력이 보존됨       | 경기 결과 기반 레이팅 갱신 잡. 과거 스냅샷이 있어 백테스트가 가능하다                                                                                                   |
