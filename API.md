# MATCH MATE — API

> Base URL: `http://localhost:3000` (로컬) · Swagger: `GET /docs`
> 인증: `Authorization: Bearer <accessToken>`(Passport-JWT). 표의 🔒 = 인증 필수, 🛡 = **ADMIN 전용**.
> 모든 요청/응답 스키마는 `packages/shared/src/schemas/*`의 **Zod 스키마 한 벌**을 프론트·서버가 공유한다.

---

## 1. 엔드포인트 요약

| 메서드   | 경로                                        | 권한 | 설명                                                               |
| -------- | ------------------------------------------- | :--: | ------------------------------------------------------------------ |
| GET      | `/health`                                   |  –   | 헬스체크(DB ping 포함)                                             |
| POST     | `/auth/register`                            |  –   | 회원가입 — 초대코드 합류 **또는** 새 팀 생성                       |
| POST     | `/auth/login`                               |  –   | 로그인 (데모 계정 포함)                                            |
| POST     | `/auth/refresh`                             |  –   | access 재발급 + **refresh 회전**                                   |
| POST     | `/auth/logout`                              |  🔒  | 현재 refresh 패밀리 폐기                                           |
| GET      | `/auth/me`                                  |  🔒  | 내 정보 + 팀 요약                                                  |
| GET      | `/auth/oauth/:provider`                     |  –   | F6. `google\|kakao\|naver` — 프로바이더 콘센트 화면으로 리다이렉트 |
| GET      | `/auth/oauth/:provider/callback`            |  –   | F6. 콜백 — 최초면 가입(초대코드/새팀), 기존이면 로그인             |
| GET      | `/teams/me/chat`                            |  🔒  | F7. 팀 채팅 이력(커서 페이지네이션)                                |
| POST     | `/teams/me/chat`                            |  🔒  | F7. 채팅 메시지 전송                                               |
| GET      | `/teams/me`                                 |  🔒  | 팀 설정(정기 일정·조끼색·초대코드)                                 |
| PATCH    | `/teams/me`                                 |  🛡   | 팀 설정 변경                                                       |
| POST     | `/teams/me/invite-code`                     |  🛡   | 초대코드 재발급                                                    |
| PUT      | `/teams/me/jerseys`                         |  🛡   | 스쿼드별 조끼 색 설정                                              |
| GET      | `/teams/me/members`                         |  🔒  | 멤버 목록(레이팅·포지션·최근 출석률)                               |
| PATCH    | `/teams/me/members/:userId`                 |  🛡   | 멤버 레이팅·포지션·권한 변경                                       |
| GET      | `/matches`                                  |  🔒  | 매치 목록(기간·상태 필터)                                          |
| POST     | `/matches`                                  |  🛡   | 매치 수동 생성                                                     |
| PATCH    | `/matches/:id`                              |  🛡   | 시각·구장 수정                                                     |
| PATCH    | `/matches/:id/status`                       |  🛡   | 상태 전이(`LIVE`/`FINISHED`/`CANCELED`)                            |
| **GET**  | **`/matches/:id/board`**                    |  🔒  | ⭐ **매치 전체 스냅샷**(재연결 복구의 단일 경로)                   |
| PUT      | `/matches/:id/vote`                         |  🔒  | 내 참석 투표(+용병 수) — upsert                                    |
| GET      | `/matches/:id/non-voters`                   |  🛡   | 미투표자 목록                                                      |
| PATCH    | `/matches/:id/guests/:guestId`              |  🛡   | 용병 이름·레이팅·포지션 조정                                       |
| POST     | `/matches/:id/checkin`                      |  🔒  | 출석 체크(`SELF` / `ADMIN` 대리)                                   |
| DELETE   | `/matches/:id/checkin/:userId`              |  🛡   | 출석 체크 취소                                                     |
| **POST** | **`/matches/:id/team-split`**               |  🛡   | ⭐ **밸런스 팀 자동 분할 실행**                                    |
| PATCH    | `/matches/:id/team-split/swap`              |  🛡   | 두 명 수동 스왑(현장 보정)                                         |
| POST     | `/matches/:id/bracket/draw`                 |  🛡   | 오프닝 추첨(무작위는 여기 한 곳뿐)                                 |
| PUT      | `/matches/:id/bracket/games/:gameNo/result` |  🛡   | ⭐ 스코어 입력·**정정** → 이후 대진 재생성                         |
| POST     | `/matches/:id/mom/vote`                     |  🔒  | MOM 익명 투표(출석자만, 1인 1표)                                   |
| GET      | `/matches/:id/mom`                          |  🔒  | 진행률 또는 개봉 결과                                              |
| GET      | `/rankings/mom`                             |  🔒  | 월간 MOM 랭킹                                                      |
| GET      | `/rankings/attendance`                      |  🔒  | 기간별 출석률 랭킹                                                 |
| GET      | `/rankings/attendance-grid`                 |  🔒  | 출석 현황 그리드(연도×멤버, F1 데이터 집계, 새 쓰기 없음)          |
| GET      | `/teams/me/dues`                            |  🔒  | 회비 납부 현황 그리드(연도×멤버, F8)                               |
| PUT      | `/teams/me/dues/:userId/:yearMonth`         |  🛡   | 회비 납부 토글(F8, ADMIN)                                          |
| GET      | `/feedback`                                 |  🔒  | 피드백 목록(상태 필터·페이지네이션)                                |
| POST     | `/feedback`                                 |  🔒  | 피드백 작성                                                        |
| PATCH    | `/feedback/:id/status`                      |  🛡   | 상태 변경                                                          |
| POST     | `/app-feedback`                             |  🔒  | 앱 자체 피드백(개발자 전용, 쓰기 전용, F5-4)                       |

**없는 것**: 매치 삭제(=`status: CANCELED`), 유저 삭제, 팀 삭제, 소켓을 통한 쓰기, `GET /app-feedback`(개발자가 DB 직접 확인).

---

## 2. 공통 규약

### 2-1. 에러 응답 (전역 예외 필터로 형태 통일)

```jsonc
{
  "statusCode": 400,
  "code": "VALIDATION_FAILED",
  "message": "guestCount는 0 이상 3 이하여야 합니다.",
  "details": [
    {
      "path": "guestCount",
      "message": "Number must be less than or equal to 3",
    },
  ],
}
```

| 코드 | 상황                                                                                          |
| ---- | --------------------------------------------------------------------------------------------- |
| 400  | Zod 검증 실패 / 상태 전이 불가(`INVALID_STATE`) / 필수 헤더 누락                              |
| 401  | 토큰 없음·만료·위조 / refresh 재사용 탐지(`TOKEN_REUSE_DETECTED`)                             |
| 403  | 권한 부족(ADMIN 전용 엔드포인트에 MEMBER 접근) — **팀이 다른 경우에는 쓰지 않는다**           |
| 404  | 리소스 없음 **또는 다른 팀의 리소스**(존재 여부를 숨기기 위해 403이 아니라 404 · SPEC NFR-P2) |
| 409  | 중복(이메일·이미 투표함 `ALREADY_VOTED`·같은 시각 매치 중복)                                  |
| 422  | 도메인 규칙 위반(인원 부족으로 분할 불가 `NOT_ENOUGH_PLAYERS`, 투표 자격 없음 `NOT_ELIGIBLE`) |

### 2-2. 날짜·숫자

- 모든 시각은 **ISO 8601 UTC 문자열**(`2026-08-01T11:00:00.000Z`). 타임존 변환은 클라이언트와 스케줄러만 한다.
- 전력 점수(`power`)는 소수점 2자리 숫자.

### 2-3. 팀 스코프

모든 🔒 엔드포인트는 **JWT의 `teamId`로 자동 스코프**된다. 경로에 팀 id를 받지 않는 이유가 이것이다(경로 파라미터로 받으면 위조 시도 표면이 생긴다).

---

## 3. Auth

### `POST /auth/register`

```jsonc
// (a) 초대코드로 기존 팀 합류
{ "email": "son@example.com", "password": "password123", "name": "영선", "inviteCode": "A7K2QP9X" }
// (b) 새 팀 생성 (생성자가 ADMIN이 된다)
{ "email": "son@example.com", "password": "password123", "name": "영선", "teamName": "수요풋살" }
```

```ts
// packages/shared/src/schemas/auth.ts
export const registerSchema = z
  .object({
    email: z.string().email(), // ⛔ 여기에는 admin 예외를 절대 넣지 않는다
    password: z.string().min(8).max(64),
    name: z.string().min(2).max(30),
    inviteCode: z.string().length(8).optional(),
    teamName: z.string().min(2).max(40).optional(),
  })
  // 둘 중 정확히 하나만 — "초대코드 합류"와 "새 팀 생성"은 상호 배타
  .refine((v) => !!v.inviteCode !== !!v.teamName, {
    message: "초대코드 또는 팀 이름 중 하나만 입력하세요.",
  });
```

- 201 응답은 로그인과 동일 형태.
- 초대코드가 없으면 **404**(`INVALID_INVITE_CODE`) — 코드 존재 여부를 유추당하지 않게 메시지를 단일화한다.
- 이메일 중복은 DB `23505`를 잡아 **409**.
- **새 팀 생성 시 함께 만들어지는 것**: 초대코드(8자 랜덤, 혼동 문자 제외), 조끼 색 기본 3세트, 생성자 `role: ADMIN`.

### `POST /auth/login`

```jsonc
{ "email": "admin", "password": "admin" } // 데모 계정 예시
```

```ts
export const loginSchema = z.object({
  // ⭐ 데모 계정 예외는 '여기 한 곳' + 'admin'이라는 리터럴 한 값에만 적용된다.
  //    회원가입/프로필 수정 스키마에는 절대 적용하지 않는다(CLAUDE.md 규약).
  email: z.union([z.literal("admin"), z.string().email()]),
  password: z.string().min(1),
});
```

- **비밀번호는 예외 없이 bcrypt 비교를 거친다.** 우회 경로·백도어 엔드포인트는 존재하지 않는다.
- 실패 시 401, 메시지는 `"이메일 또는 비밀번호가 올바르지 않습니다."` 하나로 통일(계정 존재 여부 비노출).

```jsonc
// 200
{
  "accessToken": "eyJ...", // 15분
  "user": {
    "id": "uuid",
    "email": "admin",
    "name": "데모관리자",
    "role": "ADMIN",
    "rating": "A",
    "position": "PIVO",
  },
  "team": { "id": "uuid", "name": "MATCH MATE 데모팀", "isDemo": true },
}
// + Set-Cookie: rt=<refresh>; HttpOnly; Secure; SameSite=None; Path=/auth; Max-Age=1209600
```

JWT payload: `{ sub, teamId, role }`. **이 토큰이 REST와 소켓 핸드셰이크 양쪽에 그대로 쓰인다.**

### `POST /auth/refresh`

**필수 헤더**: `X-Client-Type: web` — 없으면 400.
(커스텀 헤더가 preflight를 강제하고, preflight는 CORS 화이트리스트에서 막히므로 임의 사이트의 CSRF 트리거가 차단된다.)

Phase 1은 웹 쿠키 계약 하나만 구현한다. 요청은 `rt` 쿠키로 받고, 응답은 새 `rt` 쿠키만 내려준다(바디에 넣지 않음). Phase 2 모바일 앱이 시작되면 `X-Client-Type: mobile` 분기와 바디 `{ refreshToken }` 요청/응답 모드를 추가하면 되고, 이 웹 경로는 그대로 둔다 — 지금 미리 만들지 않는다.

```jsonc
// 200
{ "accessToken": "eyJ..." }
```

- 회전: 기존 토큰 revoke → 같은 `familyId`로 새 토큰 발급(`replacedById` 연결).
- **재사용 탐지**: 이미 revoke된 토큰이 제시되면 **패밀리 전체를 폐기**하고 401 `TOKEN_REUSE_DETECTED`(SC-14).

### `POST /auth/logout` 🔒

현재 refresh 패밀리를 전부 revoke하고 쿠키를 만료시킨다. 200 `{ "ok": true }` (멱등).

### `GET /auth/me` 🔒

```jsonc
{
  "user": {
    "id": "uuid",
    "email": "admin",
    "name": "데모관리자",
    "role": "ADMIN",
    "rating": "A",
    "position": "PIVO",
  },
  "team": {
    "id": "uuid",
    "name": "MATCH MATE 데모팀",
    "isDemo": true,
    "inviteCode": "DEMO0000",
  },
  "stats": { "attendanceRate": 0.86, "momCountThisMonth": 2 },
}
```

`inviteCode`는 **ADMIN에게만** 채워서 내려준다(MEMBER에게는 `null`).

### `GET /auth/oauth/:provider` (F6)

`provider`는 `google | kakao | naver`. 쿼리로 가입 의도를 받아 서명된 `state`에 실어 프로바이더로 리다이렉트한다.

```
GET /auth/oauth/google?intent=join&inviteCode=ABCD1234
GET /auth/oauth/google?intent=create&teamName=한발더FC
GET /auth/oauth/google?intent=login   // 이미 연동된 계정의 재로그인
```

### `GET /auth/oauth/:provider/callback` (F6)

프로바이더가 code를 실어 리다이렉트. 서버가 프로필(이메일·providerAccountId)을 조회한 뒤:

1. `OAuthAccount(provider, providerAccountId)`가 이미 있음 → 로그인 처리, `state`는 무시
2. 없고 `state.intent === 'join'` → `register()`의 초대코드 분기와 동일 트랜잭션, `passwordHash: null` + `OAuthAccount` 행 생성
3. 없고 `state.intent === 'create'` → `register()`의 새팀 분기와 동일
4. 이메일이 **이미 비밀번호 계정으로 존재** → 409 `EMAIL_LINKED_TO_PASSWORD_ACCOUNT` (F6-5, 자동 연동 안 함)

성공 시 `/auth/login`과 동일한 `AuthPayload`(쿠키 세팅 포함)를 프론트 콜백 라우트로 리다이렉트하며 전달한다.

---

## 4. Teams

### `GET /teams/me` 🔒

```jsonc
{
  "id": "uuid",
  "name": "MATCH MATE 데모팀",
  "isDemo": true,
  "regular": {
    "weekday": 6,
    "time": "20:00",
    "venueName": "OO풋살파크",
    "venueAddress": "...",
  },
  "timezone": "Asia/Seoul",
  "lateGraceMinutes": 5,
  "jerseys": [
    { "squad": "A", "label": "주황", "colorHex": "#F97316" },
    { "squad": "B", "label": "검정", "colorHex": "#111827" },
    { "squad": "C", "label": "형광", "colorHex": "#A3E635" },
  ],
  "inviteCode": "DEMO0000",
}
```

### `PATCH /teams/me` 🛡

```jsonc
{
  "name": "수요풋살",
  "regular": {
    "weekday": 3,
    "time": "20:00",
    "venueName": "...",
    "venueAddress": "...",
  },
  "lateGraceMinutes": 10,
  "monthlyDuesAmount": 30000,
}
```

- `regular`를 바꾸면 **아직 투표가 없는 미래 매치**만 재생성 대상이 된다(투표가 달린 매치는 건드리지 않는다).
- `lateGraceMinutes` 변경은 **과거 판정에 소급되지 않는다**(`isLate`가 확정 저장이기 때문).

### `POST /teams/me/invite-code` 🛡 → `{ "inviteCode": "M4T9CH7A" }`

이전 코드는 즉시 무효. 코드 유출 시 대응 수단이다.

### `PUT /teams/me/jerseys` 🛡

```jsonc
{ "jerseys": [ { "squad": "A", "label": "주황", "colorHex": "#F97316" }, ... ] }   // 3개 전부 (전량 교체)
```

`colorHex`는 `/^#[0-9A-Fa-f]{6}$/`.

### `GET /teams/me/members` 🔒

```jsonc
{
  "members": [
    {
      "id": "uuid",
      "name": "데모01",
      "role": "MEMBER",
      "rating": "S",
      "position": "GOLEIRO",
      "recent": { "attendanceRate": 0.88, "winRate": 0.55, "games": 12 },
      "momCount": 3,
    },
  ],
}
```

- `recent`는 **DATA-MODEL 6-2의 배치 집계 2쿼리**로 전원분을 한 번에 계산한다(N+1 금지).

### `PATCH /teams/me/members/:userId` 🛡

```jsonc
{
  "rating": "A",
  "position": "FIXO",
  "role": "ADMIN",
  "duesOverrideAmount": 15000,
} // 전부 optional
```

- **본인의 `role`을 MEMBER로 내릴 수 없다**(팀에 ADMIN이 0명이 되는 상황 차단) → 422 `LAST_ADMIN`.
- `duesOverrideAmount: null`로 보내면 예외 해제(팀 기본액 적용으로 복귀).

### `GET /rankings/attendance-grid?year=2026` 🔒

```jsonc
{
  "matches": [{ "id": "uuid", "kickoffAt": "2026-01-07T11:00:00Z" } /* ... */],
  "members": [
    {
      "user": { "id": "uuid", "name": "손영부" },
      "checkedMatchIds": ["uuid", "uuid"],
      "total": 28,
    },
  ],
}
```

- `AttendanceCheck`(F1-5, 실제 체크인)를 연도 단위로 집계만 한다 — 새 쓰기 액션 없음, 조회 전용.
- 프론트는 `checkedMatchIds.includes(match.id)`로 셀을 O/X로 그린다(팀이 쓰던 구글시트의 1/0 표와 동일 구조).

### `GET /teams/me/dues?year=2026` 🔒

```jsonc
{
  "year": 2026,
  "monthlyAmount": 30000,
  "members": [
    {
      "user": { "id": "uuid", "name": "손영부" },
      "overrideAmount": 15000, // null이면 팀 기본액
      "payments": {
        "2026-01": { "amount": 15000, "paidAt": "..." },
        "2026-02": null /* ... 12개월 */,
      },
      "totalPaid": 15000,
    },
  ],
}
```

### `PUT /teams/me/dues/:userId/:yearMonth` 🛡

```jsonc
{ "paid": true, "amount": 15000 } // amount 생략 시 duesOverrideAmount → Team.monthlyDuesAmount 순으로 채움
```

- `paid: false` → 해당 `(teamId, userId, yearMonth)` 행 삭제(멱등, 없어도 200).
- `paid: true` → upsert. amount 없이 재호출해도 기존 값 유지(덮어쓰지 않음).
- 다른 팀의 `userId`면 **404**.

---

## 5. Matches

### `GET /matches?from=&to=&status=` 🔒

```jsonc
{
  "items": [
    {
      "id": "uuid",
      "kickoffAt": "2026-08-01T11:00:00.000Z",
      "status": "SCHEDULED",
      "venueName": "OO풋살파크",
      "counts": {
        "going": 11,
        "notGoing": 3,
        "undecided": 4,
        "notVoted": 2,
        "guests": 2,
        "total": 13,
      },
      "myVote": "GOING",
      "squadCount": null,
    },
  ],
}
```

- 기본 범위: 오늘 −30일 ~ +30일. `counts`는 `groupBy` 1회로 전 매치분을 계산(2쿼리 고정).

### `POST /matches` 🛡

```jsonc
{
  "kickoffAt": "2026-08-08T11:00:00.000Z",
  "venueName": "OO풋살파크",
  "venueAddress": "서울 ...",
}
```

같은 팀·같은 시각이 이미 있으면 **409**(`UNIQUE(teamId, kickoffAt)`).

### `PATCH /matches/:id/status` 🛡

```jsonc
{ "status": "FINISHED" }
```

허용 전이: `SCHEDULED → LIVE | CANCELED`, `LIVE → FINISHED | CANCELED`. 그 외 400 `INVALID_STATE`.
**`FINISHED`로 전이하는 순간** 서버가 `endedAt = now()`, `momStatus = OPEN`으로 함께 설정하고 `mom:progress`를 브로드캐스트한다 → MOM 투표가 열린다.

### `GET /matches/:id/board` 🔒 ⭐

**이 API 하나가 매치 화면 전체를 그리고, 재연결 시 복구 경로도 겸한다**(SPEC NFR-R2).

```jsonc
{
  "match": {
    "id": "uuid",
    "kickoffAt": "...",
    "status": "LIVE",
    "venueName": "OO풋살파크",
    "lateGraceMinutes": 5,
    "teamsVersion": 3,
    "squadCount": 3,
    "momStatus": "NOT_OPEN",
  },
  "attendance": {
    "counts": {
      "going": 15,
      "notGoing": 2,
      "undecided": 1,
      "notVoted": 0,
      "guests": 3,
      "total": 18,
    },
    "votes": [
      {
        "user": {
          "id": "uuid",
          "name": "데모01",
          "position": "GOLEIRO",
          "rating": "S",
        },
        "status": "GOING",
        "guestCount": 1,
        "updatedAt": "...",
      },
    ],
    "guests": [
      {
        "id": "uuid",
        "name": "게스트1",
        "rating": "B",
        "position": "ALA",
        "invitedBy": { "id": "uuid", "name": "데모01" },
      },
    ],
    "myVote": { "status": "GOING", "guestCount": 1 },
  },
  "checkin": {
    "checkedInCount": 16,
    "lateCount": 2,
    "myCheckedIn": true,
    "items": [
      {
        "userId": "uuid",
        "checkedAt": "...",
        "isLate": false,
        "source": "SELF",
      },
    ],
  },
  "teamSplit": {
    "teamsVersion": 3,
    "metrics": {
      "powerStd": 1.34,
      "cost": 2.09,
      "iterations": 12,
      "converged": true,
    },
    "squads": [
      {
        "squad": "A",
        "jersey": { "label": "주황", "colorHex": "#F97316" },
        "meanPower": 68.4,
        "needsTemporaryKeeper": false,
        "members": [
          {
            "kind": "USER",
            "id": "uuid",
            "name": "데모01",
            "position": "GOLEIRO",
            "rating": "S",
            "power": 78.5,
          },
          {
            "kind": "GUEST",
            "id": "uuid",
            "name": "게스트1",
            "position": "ALA",
            "rating": "B",
            "power": 60.0,
          },
        ],
      },
    ],
  },
  "bracket": {
    "games": [
      {
        "gameNo": 1,
        "home": "A",
        "away": "B",
        "homeScore": 3,
        "awayScore": 2,
        "winner": "A",
      },
      {
        "gameNo": 2,
        "home": "B",
        "away": "C",
        "homeScore": null,
        "awayScore": null,
        "winner": null,
      },
    ],
    "nextGame": { "gameNo": 2, "home": "B", "away": "C" },
    "standings": [
      {
        "squad": "A",
        "played": 1,
        "win": 1,
        "draw": 0,
        "loss": 0,
        "gf": 3,
        "ga": 2,
        "points": 3,
      },
    ],
  },
  "mom": {
    "status": "NOT_OPEN",
    "votedCount": 0,
    "eligibleCount": 0,
    "iVoted": false,
    "result": null,
  },
}
```

- **서버 쿼리 6개 고정**(DATA-MODEL 6-1). 카운트·순위·다음 경기는 `packages/shared` 순수 함수로 메모리에서 계산한다.
- `teamSplit`이 아직 없으면 `null`, `bracket.games`가 비면 `[]`.
- 클라이언트는 이 응답 전체를 캐시 키 `['match', id, 'board']`에 넣고, **모든 소켓 이벤트는 이 캐시의 부분 갱신**만 한다.

---

## 6. Attendance

### `PUT /matches/:id/vote` 🔒

```jsonc
{ "status": "GOING", "guestCount": 1 }
```

```ts
export const voteSchema = z.object({
  status: z.enum(["GOING", "NOT_GOING", "UNDECIDED"]),
  guestCount: z.number().int().min(0).max(3).default(0),
});
```

**서버 동작 순서**

1. 매치가 내 팀 것인지 확인(아니면 404), `status`가 `SCHEDULED|LIVE`인지 확인(아니면 400).
2. **트랜잭션**: `AttendanceVote` upsert → `MatchGuest` 행 수를 `guestCount`에 맞춰 동기화(초과분 삭제 / 부족분 생성). `status !== 'GOING'`이면 내 게스트는 전부 삭제.
3. 커밋.
4. **커밋 이후** `attendance:updated` 브로드캐스트.

```jsonc
// 200
{
  "myVote": { "status": "GOING", "guestCount": 1 },
  "counts": {
    "going": 15,
    "notGoing": 2,
    "undecided": 1,
    "notVoted": 0,
    "guests": 3,
    "total": 18,
  },
}
```

### `GET /matches/:id/non-voters` 🛡

```jsonc
{ "items": [{ "id": "uuid", "name": "데모07" }], "count": 3 }
```

Phase 1은 **화면 확인까지**. Push 발송은 Phase 2(SPEC 2-7).

### `PATCH /matches/:id/guests/:guestId` 🛡

```jsonc
{ "name": "김용병", "rating": "A", "position": "GOLEIRO" }
```

용병에게도 실제 실력을 반영해 분할 품질을 올리기 위한 것. 변경 후 `attendance:updated` 브로드캐스트.

### `POST /matches/:id/checkin` 🔒

**Phase 1의 출석 소스는 2가지**(`SELF`/`ADMIN`), 둘 다 이 엔드포인트 하나로 수렴한다. Phase 2 지오펜싱이 시작되면 `GEOFENCE` 소스를 이 스키마에 유니온 분기 하나 추가하는 식으로 확장한다(ARCHITECTURE 8-2) — 지금은 만들지 않는다.

```jsonc
// (a) 본인 체크
{ "source": "SELF" }
// (b) 관리자 대리 체크 — 🛡
{ "source": "ADMIN", "userId": "uuid" }
```

```ts
export const checkinSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("SELF") }),
  z.object({ source: z.literal("ADMIN"), userId: z.string().uuid() }),
]);
```

- `ADMIN` 소스는 **ADMIN만** 호출 가능(아니면 403). `checkedById`에 누가 눌렀는지 남는다.
- **지각 판정**: `isLate = checkedAt > kickoffAt + team.lateGraceMinutes`. 체크 시점에 계산해 **행에 저장**한다.
- 이미 체크되어 있으면 **200 멱등**(중복 요청이 에러가 되지 않게 — 모바일 재시도 대비).
- 커밋 후 `checkin:updated` 브로드캐스트.

```jsonc
// 200
{
  "userId": "uuid",
  "checkedAt": "...",
  "isLate": false,
  "source": "SELF",
  "checkedInCount": 16,
  "lateCount": 2,
}
```

### `DELETE /matches/:id/checkin/:userId` 🛡

오체크 정정용. 200 멱등 + `checkin:updated`.
**주의**: 이미 MOM 투표를 한 사람의 체크를 지워도 그 표는 남는다(비식별 상태라 되돌릴 수 없다). 응답에 `warning: "MOM_VOTE_EXISTS"`를 실어 알린다.

---

## 7. Team Split ⭐

### `POST /matches/:id/team-split` 🛡

```jsonc
{ "teamCount": "auto", "excludeUserIds": ["uuid"], "seed": null }
```

```ts
export const teamSplitRequestSchema = z.object({
  teamCount: z
    .union([z.literal(2), z.literal(3), z.literal("auto")])
    .default("auto"),
  excludeUserIds: z.array(z.string().uuid()).max(10).default([]), // 노쇼 등 현장 제외
  excludeGuestIds: z.array(z.string().uuid()).max(10).default([]),
  seed: z.number().int().nullable().default(null), // null이면 서버가 생성해 저장 → "다시 나누기"는 새 seed
});
```

**서버 동작 순서**

1. 팀 격리 확인 → `status ∈ {SCHEDULED, LIVE}` 확인.
2. 참석 확정 인원 수집: `GOING` 투표자 + 해당 매치 `MatchGuest` − 제외 목록.
3. `n < 10`이면 **422 `NOT_ENOUGH_PLAYERS`**(에러 메시지에 현재 인원 포함).
4. `PlayerStatsRepository.loadStats()` — **쿼리 2회로 전원 승률·출석률**(DATA-MODEL 6-2).
5. `packages/shared`의 **순수 함수 호출**: `calcPlayerPower()` → `decideTeamCount()` → `splitTeams(players, { teamCount, seed })`.
6. **트랜잭션**: 기존 `TeamAssignment` 전량 삭제 → 새 배정 `createMany`(조끼 색·`powerSnapshot` 포함) → `Match.teamsVersion++`, `splitSeed`, `squadCount` 저장.
7. 커밋 후 `teams:assigned` **1회** 브로드캐스트.

```jsonc
// 200 — board.teamSplit과 동일한 형태(클라이언트에 변환 분기가 생기지 않게)
{
  "teamsVersion": 4,
  "seed": 1722250000123,
  "metrics": { "powerStd": 1.34, "cost": 2.09, "iterations": 12, "converged": true,
               "baselineStd": 3.87, "improvementPct": 65.4 },
  "squads": [ { "squad": "A", "jersey": {...}, "meanPower": 68.4, "needsTemporaryKeeper": false, "members": [...] } ]
}
```

- `metrics.baselineStd` = 스네이크 드래프트만 했을 때의 표준편차. **개선율을 응답에 실어** 화면과 README(SC-2)에 그대로 쓴다.
- `converged: false`(임계값 미달)여도 **에러가 아니다.** 지표를 그대로 노출하고 화면에 "인원 구성상 완전한 균형이 어렵습니다"를 띄운다 — 숨기지 않는다.
- **재실행하면 이전 배정은 완전히 대체된다.** "지우고 다시 쓴다"가 기본 동작(DATA-MODEL 5-3).

### `PATCH /matches/:id/team-split/swap` 🛡

```jsonc
{
  "a": { "kind": "USER", "id": "uuid" },
  "b": { "kind": "GUEST", "id": "uuid" },
}
```

- 두 대상의 `squad`를 서로 교환한다. **인원 불변식이 자동으로 유지**된다(1:1 스왑이므로).
- 교환 후 지표를 **재계산해 응답에 담는다** — 관리자가 자기 판단이 밸런스를 얼마나 흔들었는지 즉시 본다.
- `teamsVersion++` 후 `teams:assigned` 브로드캐스트.

---

## 8. Bracket ⭐

### `POST /matches/:id/bracket/draw` 🛡

오프닝 추첨. **이 프로젝트에서 무작위가 개입하는 유일한 지점**이다.

```jsonc
// Request (선택) — seed를 주면 추첨을 재현할 수 있다
{ "seed": null }
// 200
{ "bracketSeed": 1722250999001,
  "games": [ { "gameNo": 1, "home": "A", "away": "C", "homeScore": null, "awayScore": null, "winner": null } ],
  "nextGame": { "gameNo": 1, "home": "A", "away": "C" },
  "standings": [...] }
```

- 팀 분할이 선행돼야 한다(없으면 422 `NO_TEAM_SPLIT`).
- 이미 결과가 입력된 경기가 있으면 재추첨 거부(409 `BRACKET_IN_PROGRESS`).
- `bracketSeed`는 DB에 저장된다 → 시비가 붙어도 추첨을 재현해 보일 수 있다.

### `PUT /matches/:id/bracket/games/:gameNo/result` 🛡

```jsonc
{ "homeScore": 3, "awayScore": 2 }
```

```ts
export const gameResultSchema = z.object({
  homeScore: z.number().int().min(0).max(30),
  awayScore: z.number().int().min(0).max(30),
});
```

**서버 동작 순서 (정정 포함, 이게 F3-6의 전부)**

1. 해당 `gameNo` 결과를 저장한다. `winner`는 점수로 결정하고, 동점이면 `DRAW`(다음 대진에서는 **원정이 패자** 규칙).
2. 남은 결과 로그 전체를 `generateSchedule()`(순수 함수)에 넣어 **대진표·다음 경기·순위표를 재계산**한다.
3. `gameNo`보다 큰 기존 경기 행들을 새 프로젝션과 하나씩 비교한다:
   - **아직 스코어가 없는 행**(미진행) → 그냥 삭제. 잃을 데이터가 없어 안전하다.
   - **이미 스코어가 입력된 행**인데 새 프로젝션의 팀 조합(`squadHome`/`squadAway`)이 원래 기록과 달라졌다면 → **행과 스코어는 그대로 두고 `needsReview = true`만 세팅**. 실제 코트에서 뛴 조합과 기록된 스코어의 정합성을 서버가 임의로 재배정하지 않는다(관리자 확인 필요).
   - 이미 스코어가 있고 조합도 그대로면 → 손대지 않는다.
4. 삭제한 미진행 프런티어 자리에 새 프로젝션의 다음 경기를 생성한다 — **단, 매치 `status`가 `SCHEDULED`/`LIVE`일 때만.** `FINISHED`/`CANCELED`로 이미 닫힌 매치라면 과거 스코어를 정정하더라도 새로운 "다음 경기"를 만들지 않는다(로테이션은 매치가 열려 있는 동안만 이어진다). 1~4가 **한 트랜잭션**.
5. 커밋 후 `bracket:updated` 브로드캐스트(전체 스냅샷, `needsReview` 플래그 포함).

```jsonc
// 200
{
  "games": [
    {
      "gameNo": 1,
      "home": "A",
      "away": "B",
      "homeScore": 3,
      "awayScore": 2,
      "winner": "A",
    },
    {
      "gameNo": 2,
      "home": "B",
      "away": "C",
      "homeScore": null,
      "awayScore": null,
      "winner": null,
    },
  ],
  "nextGame": { "gameNo": 2, "home": "B", "away": "C" },
  "standings": [
    {
      "squad": "A",
      "played": 1,
      "win": 1,
      "draw": 0,
      "loss": 0,
      "gf": 3,
      "ga": 2,
      "points": 3,
    },
  ],
}
```

**룰북 요약** (`packages/shared/src/bracket/rules.ts`와 1:1 대응)

| 상황                | 다음 대진                                   |
| ------------------- | ------------------------------------------- |
| 사이클 1 · G1       | 추첨으로 뽑힌 두 스쿼드                     |
| 사이클 1 · G2       | **G1 패자 vs 남은 스쿼드**                  |
| 사이클 1 · G3       | **G1 승자 vs 남은 스쿼드**                  |
| 사이클 2+ · 1번째   | **순위 1위 vs 2위** (승점→득실→다득점→라벨) |
| 사이클 2+ · 2·3번째 | 사이클 1과 동일 패턴                        |
| 무승부              | "패자" = **원정(away) 스쿼드**              |
| 2팀 모드            | 항상 `A vs B`                               |

### `GET /matches/:id/bracket` 🔒

`board.bracket`과 동일한 형태(단독 폴링용).

---

## 9. MOM (익명 투표)

### `POST /matches/:id/mom/vote` 🔒

```jsonc
{ "targetId": "uuid" }
```

**서버 동작 순서**

1. `momStatus === 'OPEN'` 확인(아니면 400 `MOM_NOT_OPEN`).
2. **자격 검사**: 내 `AttendanceCheck`가 존재하는가 → 없으면 **422 `NOT_ELIGIBLE`**. `targetId === me` → 422. 대상도 출석자여야 함 → 422.
3. `voterHash = HMAC-SHA256(MOM_VOTE_SECRET, `${matchId}:${userId}`)` 계산. **userId는 어디에도 저장되지 않는다.**
4. `MomVote` 삽입. `UNIQUE(matchId, voterHash)` 위반이면 **409 `ALREADY_VOTED`**(SC-12).
5. 커밋 후 `mom:progress` 브로드캐스트(**투표 수만**).
6. 자격자 전원이 투표했으면 **즉시 개봉 시도**(`tryReveal` — 조건부 UPDATE로 선점, 스케줄러와 경합해도 1회만 성공 · SC-13).

```jsonc
// 201
{ "votedCount": 17, "eligibleCount": 18, "iVoted": true }
```

> 응답에 **내가 누구를 찍었는지 되돌려주지 않는다.** 화면도 "투표 완료" 상태만 표시한다 — 응답을 캐시/로그에서 주워도 정보가 없게 하기 위함.

### `GET /matches/:id/mom` 🔒

```jsonc
// 개봉 전
{ "status": "OPEN", "votedCount": 12, "eligibleCount": 18, "iVoted": true, "result": null }

// 개봉 후 (총 투표 ≥ 5)
{ "status": "REVEALED", "votedCount": 18, "eligibleCount": 18, "iVoted": true,
  "result": { "revealedAt": "...", "totalVotes": 18,
              "winners": [ { "user": { "id": "uuid", "name": "데모03" }, "voteCount": 7 } ],
              "distribution": [ { "user": {...}, "voteCount": 7 }, { "user": {...}, "voteCount": 5 } ] } }

// 개봉 후 (총 투표 < 5) — 소표본 역추적 방지(SPEC NFR-P6)
{ "status": "REVEALED", "result": { "totalVotes": 3, "winners": [ {...} ], "distribution": null } }
```

- 동점이면 `winners` 배열에 **공동 수상** 전원이 들어간다.
- `eligibleCount`는 출석 체크 인원 수. 개봉 전에는 **어떤 형태로도 대상별 득표가 나가지 않는다.**

### 개봉 (엔드포인트 없음 — 서버가 판단한다)

| 트리거           | 조건                                              |
| ---------------- | ------------------------------------------------- |
| 마지막 투표 요청 | `votedCount === eligibleCount`                    |
| 스케줄러(매 1분) | `momStatus = 'OPEN'` AND `endedAt + 30분 ≤ now()` |

둘 다 같은 `tryReveal(matchId)`를 호출하고, **조건부 UPDATE가 1행을 반환한 쪽만** `MomAward` 생성 + `mom:revealed` emit을 수행한다.
투표가 0건이면 `momStatus = 'SKIPPED'`로 닫고 emit하지 않는다.

---

## 10. Rankings

### `GET /rankings/mom?month=2026-08` 🔒

```jsonc
{
  "month": "2026-08",
  "items": [
    { "rank": 1, "user": { "id": "uuid", "name": "데모03" }, "momCount": 3 },
  ],
}
```

인덱스 I17(`mom_awards(team_id, awarded_at DESC)`)을 그대로 탄다. `groupBy` 1회 + 유저 조회 1회 = **2쿼리**.

### `GET /rankings/attendance?from=&to=` 🔒

```jsonc
{ "items": [ { "rank": 1, "user": {...}, "attended": 8, "opportunities": 8, "rate": 1.0, "lateCount": 0 } ] }
```

DATA-MODEL 6-2 (b)와 같은 집계를 재사용한다.

---

## 11. Feedback

**용어: "관리자"는 개발자가 아니라, 해당 팀 안에서 `Role=ADMIN`인 팀원(팀장급) 1명.**

### `GET /feedback?status=NEW&page=1&limit=20` 🔒 → 목록(작성자 포함, 1쿼리)

팀 스코프 조회 — **팀원 전체(ADMIN/MEMBER 무관) 조회 가능**(F5-1). 조회 범위 제한 없음.

### `POST /feedback` 🔒

```jsonc
{ "title": "출석 버튼이 너무 작아요", "content": "..." } // title 1~120, content 1~2000
```

### `PATCH /feedback/:id/status` 🛡

해당 팀의 **`Role=ADMIN` 팀원만** 호출 가능.

```jsonc
{ "status": "IN_PROGRESS" }
```

### `POST /app-feedback` 🔒

앱 자체에 대한 의견을 개발자에게 보내는 **쓰기 전용** 채널(F5-4). 팀 소속과 무관하게 로그인한 아무 사용자나 호출 가능 — 위 `Feedback`(팀내 건의함)과는 수신자·목적이 다른 별도 기능.

```jsonc
{ "content": "..." } // content 1~2000
// 201
{ "id": "uuid" }
```

조회 API는 없다 — 개발자가 Neon 콘솔/Prisma Studio로 직접 확인한다(Phase 1 YAGNI).

**실시간 없음.** TanStack Query 캐시 무효화로 충분하다(SPEC F5-3).

---

## 11b. Team Chat (F7)

### `GET /teams/me/chat?cursor=&limit=20` 🔒

```jsonc
// 200
{
  "items": [
    {
      "id": "uuid",
      "author": { "id": "uuid", "name": "데모관리자" },
      "content": "오늘 다들 오시나요",
      "createdAt": "...",
    },
  ],
  "nextCursor": "uuid | null",
}
```

### `POST /teams/me/chat` 🔒

```jsonc
{ "content": "..." } // 1~2000자
// 201 — 저장 커밋 후 chat:message 소켓 브로드캐스트(13장 참고)
```

**실시간 있음** — F5(팀내 건의함)와 달리 F7은 즉시성이 핵심이라 소켓을 붙인다.

---

## 12. Health

```jsonc
// GET /health → 200
{ "status": "ok", "db": "up", "uptime": 1234 }
```

---

## 13. WebSocket

### 13-1. 연결

| 항목      | 값                                                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| URL       | REST와 **동일 오리진·동일 포트**(기본 네임스페이스 `/`)                                                                             |
| 인증      | `handshake.auth.token` = REST와 **같은 access token**                                                                               |
| 인증 시점 | 연결 시 1회(`server.use()` 미들웨어). 실패 시 `next(new Error(...))`                                                                |
| 자동 룸   | 인증 성공 시 `team:{teamId}` 자동 join — **F7 팀 채팅 실시간 전달에 사용**(Phase 1엔 준비만 해두고 미사용이었던 자리를 F7이 채웠다) |
| 매치 룸   | 클라이언트가 `match:join`을 보내야 join. **서버가 팀 소속을 검증**한다                                                              |

```ts
const socket = io(import.meta.env.VITE_API_URL, {
  auth: { token: accessToken },
  autoConnect: false, // 로그인 후 수동 connect
});
socket.on("connect_error", (err) => {
  // 미들웨어 거부 → socket.active === false → 자동 재연결하지 않는다.
  // 토큰 만료면 /auth/refresh로 새 access를 받아 소켓을 재생성한다(무한 재시도 금지 · SC-19).
});
```

### 13-2. 클라이언트 → 서버 (2개뿐, 둘 다 룸 관리용)

| 이벤트        | 페이로드      | ack 응답                                             | 인가                                   |
| ------------- | ------------- | ---------------------------------------------------- | -------------------------------------- |
| `match:join`  | `{ matchId }` | `{ ok: true }` / `{ ok: false, error: 'NOT_FOUND' }` | **매치가 내 팀 것인지 DB 확인**(SC-16) |
| `match:leave` | `{ matchId }` | `{ ok: true }`                                       | 없음(자기 소켓 룸 탈퇴)                |

**쓰기는 전부 REST다.** 소켓으로 상태를 바꾸는 경로는 존재하지 않는다 → 검증·인증·문서화를 두 벌 만들지 않는다.

### 13-3. 서버 → 클라이언트 (전부 `match:{matchId}` 룸 브로드캐스트)

| 이벤트               | 트리거                           | payload                                                                                            | 클라이언트 처리                                    |
| -------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `attendance:updated` | `PUT /vote`, 게스트 변경 커밋 후 | `{ matchId, counts, changed: { userId, status, guestCount } \| null, guests }`                     | board 캐시의 `attendance` 부분 교체                |
| `checkin:updated`    | 체크인/취소 커밋 후              | `{ matchId, checkedInCount, lateCount, changed: { userId, checkedAt, isLate, source, removed? } }` | `checkin` 부분 교체                                |
| `teams:assigned`     | 분할·수동 스왑 커밋 후 **1회**   | `{ matchId, teamsVersion, metrics, squads }` (**전체 스냅샷**)                                     | `teamsVersion`이 캐시보다 클 때만 `teamSplit` 교체 |
| `bracket:updated`    | 결과 입력·정정 커밋 후           | `{ matchId, games, nextGame, standings }` (**전체 스냅샷**)                                        | `bracket` 통째로 교체                              |
| `mom:progress`       | MOM 투표 커밋 후 / MOM 오픈 시   | `{ matchId, votedCount, eligibleCount }` ← **대상 정보 없음**                                      | `mom` 진행률만 갱신                                |
| `mom:revealed`       | 개봉 트랜잭션 커밋 후 **1회**    | `{ matchId, revealedAt, totalVotes, winners, distribution \| null }`                               | `mom.result` 채우고 결과 카드 노출                 |

**`team:{teamId}` 룸 브로드캐스트(F7, 매치 룸과 별개)**

| 이벤트         | 트리거            | payload                                            | 클라이언트 처리                   |
| -------------- | ----------------- | -------------------------------------------------- | --------------------------------- |
| `chat:message` | 채팅 전송 커밋 후 | `{ id, author: { id, name }, content, createdAt }` | 채팅 목록에 append(중복이면 무시) |

**규칙 4개**

1. **커밋 이후에만 emit.** 롤백된 상태를 화면에 띄우지 않는다.
2. **emit 실패가 HTTP 응답을 실패시키지 않는다.** 진실은 DB에 있고 클라이언트는 스냅샷으로 복구한다.
3. **`teams:assigned` / `bracket:updated`는 부분 diff가 아니라 전체 스냅샷**을 보낸다. 계산이 원자적이라 부분 갱신이 의미가 없고, 클라이언트 병합 로직도 사라진다.
4. **버전 필드로 순서 역전을 방어**한다(`teamsVersion`). 늦게 도착한 오래된 이벤트는 클라이언트가 버린다.

`payload` 타입은 전부 `packages/shared/src/socket-events.ts`에 있고, **서버 emit과 클라이언트 핸들러가 같은 타입을 import**한다. 이벤트명도 문자열 리터럴이 아니라 상수로 쓴다.

### 13-4. 재연결 계약 (SPEC SC-18의 구현 계약)

```ts
socket.on("connect", () => {
  // 최초 연결과 재연결 모두 이 핸들러를 탄다.
  socket.emit("match:join", { matchId }); // 룸 재가입
  queryClient.invalidateQueries({ queryKey: ["match", matchId, "board"] }); // ⭐ 스냅샷 우선
});
```

- 이 두 줄이 "끊긴 동안 유실된 emit"을 DB 진실로 덮어쓴다.
- 소켓 이벤트는 **같은 캐시 키의 부분 갱신**만 하므로, 스냅샷과 이벤트가 두 벌의 상태가 되지 않는다.
- 보조 안전망: TanStack Query `refetchOnWindowFocus`(기본 true).
