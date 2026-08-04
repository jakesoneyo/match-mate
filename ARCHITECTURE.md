# MATCH MATE — ARCHITECTURE

> 이 문서의 중심은 **① 계산 로직을 어디에 두는가(`packages/shared` 순수 함수)** 와 **② 팀 데이터 물리 격리**다.
> 소켓·REST·배포는 pingboard에서 검증된 구조를 그대로 재사용한다(재발명 금지).

---

## 1. 시스템 구성도

```mermaid
graph TB
    subgraph Client["브라우저 (apps/web)"]
        UI["React + Vite<br/>Tailwind v4"]
        TQ["TanStack Query<br/>(서버 상태 · board 캐시가 유일한 진실)"]
        ZS["Zustand<br/>(accessToken 메모리 · 소켓 연결상태)"]
        SIO["socket.io-client"]
        UI --> TQ
        UI --> ZS
        ZS --> SIO
        SIO -. "attendance/checkin/teams/bracket/mom<br/>→ board 캐시 부분 갱신" .-> TQ
    end

    subgraph Shared["packages/shared (웹 · API · Phase2 앱 공용)"]
        ZOD["Zod 스키마<br/>(요청·응답·소켓 페이로드)"]
        ALGO["⭐ 순수 함수<br/>splitTeams / generateSchedule<br/>calcPlayerPower / decideTeamCount"]
    end

    subgraph API["apps/api — NestJS (Render, 단일 인스턴스)"]
        REST["REST Controllers<br/>auth · teams · matches · attendance<br/>team-split · bracket · mom · rankings · feedback · health"]
        GW["MatchGateway<br/>room: match:{matchId}"]
        SVC["Services<br/>(트랜잭션 경계 · 인가 · 부수효과)"]
        SCHED["@nestjs/schedule<br/>정기매치 생성 · MOM 개봉 검사"]
        GUARD["JwtAuthGuard + RolesGuard<br/>+ TeamScope 규약"]
        REST --> GUARD --> SVC
        SVC --> GW
        SCHED --> SVC
    end

    DB[("Neon Postgres<br/>프로젝트 전용 DB")]

    TQ -- "HTTPS · Bearer access token" --> REST
    SIO -- "WebSocket · handshake.auth.token" --> GW
    SVC -- "Prisma 7 + @prisma/adapter-pg (TCP)" --> DB
    UI -.->|import| Shared
    SVC -.->|import| Shared

    style ALGO fill:#fde68a,stroke:#b45309
    style GW fill:#bfdbfe,stroke:#1d4ed8
    style GUARD fill:#fecaca,stroke:#b91c1c
```

**핵심 배치 원칙 4가지**

1. **계산은 `packages/shared`, 부수효과는 `apps/api`.** `splitTeams()`·`generateSchedule()`은 DB도 소켓도 시간도 모른다. 서비스가 "데이터를 모아 → 순수 함수를 부르고 → 결과를 저장·브로드캐스트"하는 3단 구조를 지킨다. 이래야 알고리즘이 DB 없이 단독 테스트된다(SPEC SC-1~SC-9).
2. **같은 스키마를 웹과 서버가 공유한다.** Zod 스키마 한 벌이 프론트 폼 검증·서버 입력 검증·소켓 페이로드 타입을 전부 담당한다. 타입 불일치가 컴파일 타임에 죽는다.
3. **DB가 유일한 진실, 소켓은 힌트 채널.** 재연결하면 `GET /matches/:id/board` 스냅샷으로 화면 전체를 다시 그린다.
4. **팀 격리는 쿼리 레벨에서.** 모든 팀 스코프 조회의 `where`에 `teamId`가 들어간다. 앱 레이어 필터링에 의존하지 않는다.

---

## 2. 모노레포 폴더 구조

```
match-mate/
├─ SPEC.md · ARCHITECTURE.md · DATA-MODEL.md · API.md · PLAN.md
├─ README.md                      # 실행법 · 다이어그램 · 알고리즘 before/after 수치 · 데모 GIF
├─ pnpm-workspace.yaml            # apps/*, packages/*
├─ .github/workflows/ci.yml       # typecheck → lint → build → test (shared/api/web)
│
├─ packages/shared/               # ⭐ 웹·API·(Phase2 앱) 공용. tsup으로 ESM+CJS+d.ts 빌드
│  ├─ src/
│  │  ├─ index.ts
│  │  ├─ constants.ts             # 알고리즘 상수 전부 (매직넘버 금지 · NFR A-3)
│  │  ├─ types.ts                 # Squad · Position · Rating · VoteStatus · CheckinSource
│  │  ├─ rng.ts                   # mulberry32 시드 PRNG (Math.random 금지)
│  │  ├─ balance/
│  │  │  ├─ power.ts              # calcPlayerPower — 레이팅·승률·출석률 → 전력 점수
│  │  │  ├─ team-count.ts         # decideTeamCount(n)
│  │  │  ├─ cost.ts               # 비용 함수(전력 표준편차 + 포지션 편중)
│  │  │  └─ split.ts              # ⭐ splitTeams — 스네이크 드래프트 + hill-climbing
│  │  ├─ bracket/
│  │  │  ├─ rules.ts              # 룰북(사이클 패턴 · 무승부 처리 · 순위 산정)
│  │  │  └─ schedule.ts           # ⭐ generateSchedule — 결과 로그 → 전체 대진 투영
│  │  ├─ schemas/                 # Zod: auth · team · match · attendance · split · bracket · mom · feedback
│  │  └─ socket-events.ts         # 이벤트명 상수 + 페이로드 타입(서버·클라 동일 소스)
│  └─ test/                       # Vitest — 알고리즘 단독 테스트 (DB 불필요)
│
├─ apps/api/                      # NestJS
│  ├─ Dockerfile                  # multi-stage + pnpm deploy
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  └─ migrations/
│  ├─ prisma.config.ts            # Prisma 7: datasource url + migrate 설정
│  ├─ scripts/seed-admin.ts       # ⭐ 데모 팀 + admin 계정 (멱등)
│  ├─ src/
│  │  ├─ main.ts                  # CORS 화이트리스트 · ZodValidationPipe · Swagger · cookie-parser
│  │  ├─ app.module.ts
│  │  ├─ prisma/prisma.service.ts # PrismaClient + @prisma/adapter-pg
│  │  ├─ common/
│  │  │  ├─ guards/ (jwt-auth · roles)
│  │  │  ├─ decorators/ (current-user · roles)
│  │  │  ├─ filters/http-exception.filter.ts
│  │  │  └─ zod/ (zod-validation.pipe · zod-to-swagger)
│  │  ├─ health/
│  │  ├─ auth/                    # register(초대코드|팀생성) · login · refresh(회전) · logout · me
│  │  ├─ teams/                   # 팀 설정 · 멤버 관리 · 초대코드 · 조끼색
│  │  ├─ matches/                 # 매치 CRUD + ⭐ board 스냅샷 + 정기매치 스케줄러
│  │  ├─ attendance/              # 투표 · 게스트 동기화 · 체크인 · 미투표자
│  │  ├─ team-split/              # ⭐ 데이터 수집 → shared.splitTeams → 저장 → emit
│  │  │  └─ player-stats.repository.ts   # 승률·출석률 배치 집계 (N+1 금지)
│  │  ├─ bracket/                 # ⭐ 결과 로그 → shared.generateSchedule → 저장 → emit
│  │  ├─ mom/                     # 익명 투표 · HMAC 해시 · 개봉(스케줄 + 즉시) · 수상 확정
│  │  ├─ rankings/                # 월간 MOM · 출석률
│  │  ├─ feedback/                # 초경량 CRUD (소켓 없음)
│  │  └─ realtime/
│  │     ├─ match.gateway.ts      # ⭐ 소켓 인증 · 룸 인가 · emit 헬퍼
│  │     └─ realtime.module.ts
│  └─ test/                       # *.spec.ts (단위) · *.int-spec.ts (Testcontainers)
│
└─ apps/web/                      # Vite + React
   ├─ src/
   │  ├─ lib/ (api.ts · socket.ts · queryClient.ts)
   │  ├─ stores/auth.store.ts     # accessToken은 메모리에만
   │  ├─ hooks/
   │  │  ├─ useMatchBoard.ts      # board 스냅샷 쿼리
   │  │  └─ useMatchSocket.ts     # ⭐ 연결/재연결 → 스냅샷 재조회, 이벤트 → 캐시 부분 갱신
   │  ├─ features/
   │  │  ├─ attendance/ · team-split/ · bracket/ · mom/ · feedback/ · team/
   │  └─ pages/ (Login · Register · Dashboard · MatchDetail · TeamManage · Rankings · Feedback)
   └─ vite.config.ts
```

**왜 pnpm 워크스페이스인가 (pingboard와 다른 판단)**
pingboard(S 티어)는 공유 코드가 없어서 폴더 2개로 충분했다. 여기서는 **알고리즘과 Zod 스키마를 웹·서버가 같이 쓰고, Phase 2 앱이 세 번째 소비자로 붙는다.** 코드 복붙 대신 워크스페이스가 맞다.
**turbo/nx는 쓰지 않는다** — 패키지 3개에 캐시 오케스트레이터는 과설계다. `pnpm -r --filter` 스크립트로 충분(ponytail).

**`packages/shared` 배포 형태**: `tsup`으로 ESM+CJS+`.d.ts`를 뽑고 `exports` 필드로 노출한다.

- 이유: NestJS는 CJS, Vite는 ESM이라 **한쪽 포맷만 뽑으면 반드시 한쪽이 깨진다.**
- 개발 중엔 `tsup --watch`, 빌드/도커에선 `pnpm --filter @match-mate/shared build`가 api·web 빌드보다 **먼저** 실행된다.

---

## 3. 인증 흐름

### 3-1. 토큰 구조 (Phase 2를 미리 고려한 설계)

| 토큰        | 수명 | 웹 저장소                                  | 모바일(Phase 2) 저장소 | 용도                          |
| ----------- | ---- | ------------------------------------------ | ---------------------- | ----------------------------- |
| **Access**  | 15분 | **메모리(Zustand)** — localStorage 아님    | `expo-secure-store`    | REST Bearer + 소켓 핸드셰이크 |
| **Refresh** | 14일 | `httpOnly; Secure; SameSite=None` **쿠키** | `expo-secure-store`    | access 재발급 (회전)          |

JWT payload: `{ sub: userId, teamId, role }`.
**`teamId`와 `role`을 토큰에 넣는 이유**: 모든 요청이 팀 스코프이고 대부분의 가드가 이 둘만 본다. 매 요청 유저 조회 1회를 없앤다.
**트레이드오프**: 권한/소속이 바뀌어도 최대 15분간 옛 값이 유효하다. Access 수명을 15분으로 짧게 잡은 이유가 이것이며, 팀 이동은 Phase 1에 없으므로 실질 위험이 없다. README에 명시한다.

### 3-2. 회전 + 재사용 탐지

```mermaid
sequenceDiagram
    autonumber
    participant C as 클라이언트
    participant API as /auth/refresh
    participant DB as refresh_tokens

    C->>API: POST /auth/refresh (쿠키 or 바디) + X-Client-Type 헤더
    API->>DB: SELECT ... WHERE tokenHash = sha256(제시된 토큰)
    alt 없음
        API-->>C: 401
    else 이미 revoked (= 재사용!)
        API->>DB: UPDATE ... SET revokedAt=now() WHERE familyId = ? (패밀리 전체)
        Note over API,DB: 탈취된 토큰이 돌아다닌다는 신호 → 해당 기기 계보를 통째로 끊는다
        API-->>C: 401 TOKEN_REUSE_DETECTED
    else 정상
        API->>DB: 기존 행 revoke + 새 행 insert (같은 familyId, replacedById 연결)
        API-->>C: 200 { accessToken }
    end
```

- 저장은 **원문이 아니라 `sha256(token)`**. DB 유출 시 토큰이 그대로 쓰이지 않게 한다(bcrypt가 아닌 sha256인 이유: 128비트 랜덤 토큰이라 사전 공격 대상이 아니고, refresh는 요청마다 조회되므로 비용이 싼 해시가 맞다).
- **Phase 1은 웹 쿠키 계약 하나만**. `/auth/refresh`는 `X-Client-Type: web` 헤더를 요구해 preflight를 강제(CSRF 방어, SPEC NFR S-2). Phase 2 모바일 앱이 시작되면 이 헤더 체크에 `mobile` 분기와 바디 응답 모드를 추가하면 되고, 지금 있는 웹 경로는 그대로 둔다 — 미리 만들어두지 않는다.
  - `web` → refresh는 **쿠키로만** 오가고 응답 바디에 넣지 않는다.
  - `mobile` → 쿠키를 못 쓰므로 바디에 담아 내려준다. **지금 만들어 두어 Phase 2에서 API를 다시 뜯지 않는다.**
- **CSRF 방어**: Vercel(웹)과 Render(API)는 서로 다른 사이트라 refresh 쿠키는 `SameSite=None`일 수밖에 없다. 그래서 `/auth/refresh`는 **커스텀 헤더 `X-Client-Type`을 필수**로 요구한다. 커스텀 헤더는 preflight를 강제하고, preflight는 CORS 화이트리스트에서 거부되므로 **임의 사이트가 사용자의 쿠키로 refresh를 트리거할 수 없다.** (헤더 없는 요청은 400)

### 3-3. 권한 (RBAC · 2단계면 충분)

| 역할     | 할 수 있는 것                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `ADMIN`  | 매치 생성/상태 변경, 팀 나누기, 대진 결과 입력, 멤버 레이팅·권한 편집, 초대코드 재발급, 피드백 상태 변경, 대리 출석 체크 |
| `MEMBER` | 본인 투표·본인 출석 체크·MOM 투표·피드백 작성·모든 조회                                                                  |

`@Roles('ADMIN')` + `RolesGuard`. 3단계(OWNER) 도입은 팀 양도 기능이 생길 때 — 지금은 없다(ponytail).

### 3-4. 팀 스코프 격리 규약 (NFR-P) ⭐

가드로는 부족하다(가드는 "이 사람이 ADMIN인가"만 안다). **리소스가 내 팀 것인지**는 쿼리에서 강제한다.

```ts
// ✅ 규약: 팀 스코프 조회는 항상 id + teamId 복합 조건
const match = await this.prisma.match.findFirst({
  where: { id: matchId, teamId: user.teamId }, // teamId 없는 findUnique 금지
});
if (!match) throw new NotFoundException(); // 403 아님 — 존재 여부를 숨긴다
```

- 코드 리뷰 규칙: **팀 스코프 모델에 `findUnique({ where: { id } })`를 쓰지 않는다.** 항상 `findFirst`(+`teamId`) 또는 `updateMany`/`deleteMany`(+`teamId`).
- 이 규약이 지켜지는지는 통합 테스트(SC-10)가 지킨다: 데모 팀 계정으로 실팀 리소스 id를 전부 호출해 404를 단언한다.
- **왜 Prisma 미들웨어($extends)로 자동 주입하지 않는가**: 자동 주입은 편하지만 "이 쿼리가 왜 안전한가"가 코드에서 사라진다. 팀 수가 많지 않고 엔드포인트도 30개 이하라, **명시적으로 쓰고 테스트로 강제**하는 쪽이 리뷰 가능성이 높다. (규모가 커지면 확장으로 옮기는 게 맞다 — README에 서술)

---

## 4. 알고리즘 설계 ⭐ (이 프로젝트의 본체)

### 4-1. 선수 전력 점수 `calcPlayerPower`

```
ratingPoint = { S: 90, A: 75, B: 60, C: 45 }[rating]

# 소표본 축소추정(shrinkage) — 신입이 1승 1패로 튀는 걸 막는다
winRate  = (wins     + 3 * 0.5) / (games       + 3)
attRate  = (attended + 2 * 0.5) / (opportunity + 2)

power = 0.70 * ratingPoint + 0.20 * (100 * winRate) + 0.10 * (100 * attRate)
```

| 요인      | 가중치 | 실전 변동폭       | 왜 이 가중치인가                                                                               |
| --------- | ------ | ----------------- | ---------------------------------------------------------------------------------------------- |
| 레이팅    | 0.70   | **31.5점**(45~90) | 관리자가 눈으로 확인해 부여한 값. 가장 안정적이고 신뢰도 높은 신호라 지배적이어야 한다         |
| 최근 승률 | 0.20   | 실측 6~14점       | 팀 성적이라 개인 기여의 노이즈가 크다. 방향성만 반영                                           |
| 출석률    | 0.10   | 실측 6~10점       | 실력이 아니라 **팀 기여도** 보정. 자주 나오는 사람이 팀 호흡에서 유리하다는 현장 감각의 수치화 |

**수치 검증**: 레이팅이 만드는 격차(31.5)가 폼 요인 합(실전 10~24)보다 크다 → **레이팅이 뒤집히지 않는다.**
동시에 같은 레이팅 안에서는 폼이 순서를 가른다. 이 균형이 깨지지 않는지가 상수 조정의 기준이며, 상수는 전부 `constants.ts`에 있다.

**축소추정을 쓰는 이유(면접 포인트)**: 첫 경기 참가자가 1승 0패면 승률 100%가 되어 전력이 +20점 부풀려진다. 가상의 무승부 3경기를 미리 넣어두면(`(1+1.5)/(1+3)=0.625`) 표본이 쌓일수록 진짜 승률로 수렴한다. **베이지안 사전분포의 가장 단순한 형태**다.

### 4-2. 비용 함수 `cost`

```
teamMeanPower[t] = sum(power of members) / count(members)
powerStd         = 표본표준편차(teamMeanPower)      # 주 지표
positionPenalty  = Σ_position 표준편차(팀별 해당 포지션 인원 수)
gkPenalty        = GK 없는 팀 수 × 10               # 하드 제약이 깨졌을 때만

cost = powerStd + 1.5 * positionPenalty + gkPenalty
```

**왜 합(sum)이 아니라 평균(mean)인가**: 인원이 7명인 팀과 6명인 팀도 **피치 위에는 5명씩** 올라가고 나머지는 교대한다. 합으로 비교하면 인원 많은 팀이 항상 "강한 팀"으로 계산되어 엉뚱한 보정이 들어간다. 팀 인원 차이는 최대 1명(SC-4)이라 평균이 실제 체감 전력에 더 가깝다.

### 4-3. 분할 알고리즘 `splitTeams`

```mermaid
flowchart TD
    A["입력: 선수 배열(power·position 포함)<br/>opts: teamCount·seed"] --> B["① decideTeamCount<br/>10~14 → 2팀 / 15~18 → 3팀"]
    B --> C["② GK 선배정<br/>GOLEIRO를 전력순으로 팀에 1명씩 라운드로빈"]
    C --> D["③ 나머지를 전력 내림차순 정렬<br/>(동점은 seed PRNG로 셔플 → 재추첨 지원)"]
    D --> E["④ 스네이크 드래프트<br/>1→2→3→3→2→1 배정 · O(n log n)"]
    E --> F["⑤ hill-climbing<br/>모든 1:1 스왑 후보(≤153개) 평가"]
    F --> G{"최선 스왑이<br/>cost를 낮추는가?"}
    G -- 예 --> H["적용 후 반복<br/>(동점 스왑은 userId 사전순으로 결정)"]
    H --> I{"cost ≤ 임계값<br/>또는 200회 초과?"}
    I -- 아니오 --> F
    I -- 예 --> J
    G -- 아니오 --> J["⑥ 결과 반환<br/>{ squads, powerStd, cost, iterations, converged, needsTemporaryKeeper }"]

    style E fill:#fde68a,stroke:#b45309
    style F fill:#fde68a,stroke:#b45309
```

| 단계 | 복잡도                | 근거                                                                                                                       |
| ---- | --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| ②    | O(g)                  | 골키퍼는 대체 불가 포지션이라 **점수로 흥정할 대상이 아니다** → 먼저 못 박고 시작                                          |
| ④    | O(n log n)            | 스네이크는 그리디 중에서도 편차가 작은 초기해를 준다. 여기서 이미 "대충 맞는" 상태가 됨                                    |
| ⑤    | O(n² · iters), n ≤ 18 | 후보 스왑 최대 153개 × 200회 = 3만 회 비용 평가. **50ms 안쪽**(SC-6). 스왑만 쓰므로 팀 인원 불변식이 공짜로 지켜진다(SC-4) |

**왜 최적해를 구하지 않는가 (면접 핵심 답변)**

- 다방향 수 분할(multiway number partitioning)은 **NP-hard**다. 여기에 포지션 분산·GK 하드 제약까지 붙으면 목적함수가 다중이 되어 정확한 최적화는 훨씬 더 커진다.
- 반면 **현장 요구는 "완벽한 균형"이 아니라 "몰빵이 아닐 것"** 이다. 표준편차 2점(=레이팅 반 등급 이하)이면 사람은 차이를 못 느낀다.
- 그래서 목표를 **"임계값 이하로 몇 ms 안에, 언제나 같은 답으로"** 로 잡았다. 최적성 대신 **속도·결정론·설명 가능성**을 샀다.
- 검증은 주장 대신 수치로 한다: 스네이크만 vs hill-climbing 후의 비용 개선율을 벤치로 뽑아 README에 싣는다(SC-2).

**결정론 설계**: 동점 스왑은 `(costDelta, userIdA, userIdB)` 사전순으로 고른다. `Math.random()`은 코드베이스 어디에도 없고, 무작위는 **seed PRNG(mulberry32)** 로만 들어온다. seed는 DB(`Match.splitSeed`)에 저장되므로 "그때 그 팀 나누기"를 언제든 재현할 수 있다.

### 4-4. 대진 생성 `generateSchedule` (결과 로그 → 대진표 투영)

```
generateSchedule(results: GameResult[], { squadCount, openingPair })
  → { games, nextGame, standings }
```

**사이클 1 (G1~G3) — 결과와 무관한 고정 라운드로빈**

| 경기  | 대진                 | 쉬는 팀 |
| ----- | -------------------- | ------- |
| Game1 | `A vs B` (추첨 결과) | C       |
| Game2 | `G1 패자 vs C`       | G1 승자 |
| Game3 | `G1 승자 vs C`       | G1 패자 |

→ 3경기 만에 A-B, B-C, A-C가 모두 성사되고 **전원 2경기·1휴식**. 완전 대칭이다(SC-7).

**사이클 2 이후 (G4~) — 순위 기반 결정론**

1. 직전까지의 순위를 계산한다: `승점(승3·무1·패0) → 득실차 → 다득점 → 라벨(A<B<C)`
2. 새 사이클 첫 경기 = **1위 vs 2위**, 3위가 대기
3. 나머지는 사이클 1과 **완전히 같은 패턴**(패자 vs 3위 → 승자 vs 3위)

→ 매 사이클이 라운드로빈이라 출전 수 편차가 누적되지 않고(SC-9), 상위권끼리 먼저 붙어 경기 텐션도 산다. **무작위는 오프닝 추첨 단 한 번뿐이다.**

**무승부 처리**: 무승부면 "패자"를 **원정(뒤에 적힌) 스쿼드**로 정의한다. 룰북에 한 줄로 적히고, 코드에서 분기 하나로 끝나며, 결정론이 깨지지 않는다.

**대진표 = 투영(projection)이라는 결정** ⭐

```mermaid
flowchart LR
    LOG["append-only 결과 로그<br/>bracket_games(gameNo, score, winner)"] --> F["generateSchedule()<br/>순수 함수"]
    F --> V["대진표 · 다음 경기 · 순위표"]
    E["Game2 점수 정정"] --> LOG
    F -.->|"이후 경기 전부 재생성"| V
```

- 대진표를 "쌓아가는 상태"로 두면 점수 정정이 특수 케이스가 되어 버그의 온상이 된다.
- **결과 로그만 진실**로 두고 매번 전체를 다시 계산하면(경기 수 ≤ 20, 계산 1ms 미만) 정정이 **기본 동작**이 된다.
- 저장 방식: 정정 시 `gameNo > 수정한 경기` 인 행을 삭제하고 새로 생성하는 것을 **한 트랜잭션**으로 처리(DATA-MODEL 5-3). 같은 로그로 두 번 계산하면 결과가 같다(SC-8 멱등성).

### 4-5. 승률·출석률 배치 집계 (N+1 방지)

`splitTeams`에는 18명분의 승률·출석률이 필요하다. 순진하게 짜면 **선수 1명당 쿼리 2회 = 36쿼리**가 된다.
→ `PlayerStatsRepository.loadStats(teamId, userIds, windowMatches)` **단 2쿼리**로 전원분을 한 번에 가져온다(SQL은 DATA-MODEL 6-2).
호출부는 `Map<userId, PlayerStat>`을 받아 순수 함수에 넘긴다. 이 경계 덕분에 알고리즘 테스트에는 DB가 전혀 필요 없다.

---

## 5. WebSocket 게이트웨이 설계

### 5-1. 연결 인증 — pingboard 방식 그대로

`afterInit(server)`에서 `server.use()` 미들웨어로 JWT를 검증하고, 실패 시 `next(new Error('UNAUTHORIZED'))`.
**`handleConnection` 안에서 `disconnect()` 하지 않는다** — 그러면 클라이언트가 일시 끊김으로 오해해 무한 재연결 루프를 돈다(pingboard에서 검증한 실패 모드, SC-19).
성공 시 `socket.data = { userId, teamId, role }`.

### 5-2. 룸 구조와 인가 ⭐ (pingboard와 다른 점)

| 룸                | 언제 join                      | 용도                                                    |
| ----------------- | ------------------------------ | ------------------------------------------------------- |
| `team:{teamId}`   | 연결 즉시 자동                 | 팀 전체 공지성 이벤트(현재는 미사용, Phase 2 확장 자리) |
| `match:{matchId}` | 클라이언트가 `match:join` 발신 | 매치 상세 화면을 보는 사람들에게만 전달 — 팬아웃 축소   |

pingboard는 **클라이언트 → 서버 이벤트가 0개**였다. 여기서는 매치 룸이 필요해서 **2개만** 연다.

```ts
@SubscribeMessage('match:join')
async join(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
  const { matchId } = matchJoinSchema.parse(body);           // Zod 검증
  // ⭐ 인가: 이 매치가 내 팀 것인지 DB로 확인한다. 확인 없이 join하면
  //    남의 팀 matchId만 알면 그 팀의 실시간 데이터를 전부 엿볼 수 있다(SC-16).
  const ok = await this.matches.existsInTeam(matchId, socket.data.teamId);
  if (!ok) return { ok: false, error: 'NOT_FOUND' };          // ack로만 응답, 룸 미가입
  socket.join(`match:${matchId}`);
  return { ok: true };
}
```

- **쓰기는 전부 REST.** 소켓으로 들어오는 것은 룸 입/퇴장뿐이라 "소켓 쓰기 경로의 검증"이라는 두 번째 보안 표면이 생기지 않는다.
- 룸 탈퇴·정리는 socket.io가 disconnect 시 자동 처리한다 → pingboard의 `UserSocketRegistry` 같은 별도 자료구조가 **필요 없다**(팀 연결 수를 화면에 띄우지 않기 때문). 필요 없는 구조는 만들지 않는다(ponytail).

### 5-3. 이벤트 목록 (서버 → 클라이언트, 전부 `match:{matchId}` 룸)

| 이벤트               | 트리거                              | 페이로드 요지                                                  | 어떤 화면이 갱신되나     |
| -------------------- | ----------------------------------- | -------------------------------------------------------------- | ------------------------ |
| `attendance:updated` | 참석 투표 저장 커밋 후              | `{ matchId, counts, changed: { userId, status, guestCount } }` | 참석 현황 패널·총원 배지 |
| `checkin:updated`    | 출석 체크/취소 커밋 후              | `{ matchId, checkedInCount, lateCount, changed: {...} }`       | 출석 명단·지각 표시      |
| `teams:assigned`     | 팀 나누기/수동 스왑 커밋 후 **1회** | `{ matchId, teamsVersion, squads[], metrics }`                 | 팀 분할 카드 전체 교체   |
| `bracket:updated`    | 스코어 입력·정정 커밋 후            | `{ matchId, games[], nextGame, standings[] }`                  | 대진표·순위표 전체 교체  |
| `mom:progress`       | MOM 투표 저장 커밋 후               | `{ matchId, votedCount, eligibleCount }` ← **대상 정보 없음**  | MOM 진행률 바            |
| `mom:revealed`       | 개봉 트랜잭션 커밋 후 **1회**       | `{ matchId, winners[], totalVotes, distribution? }`            | MOM 결과 카드            |

**설계 규칙 4개**

1. **커밋 이후에만 emit.** 롤백된 상태를 화면에 띄우지 않는다(pingboard와 동일).
2. **emit 실패가 HTTP 응답을 실패시키지 않는다.** 소켓은 힌트 채널이고 진실은 DB에 있다.
3. **덩어리로 보낸다.** `teams:assigned`·`bracket:updated`는 부분 diff가 아니라 **전체 스냅샷**을 싣는다. 계산이 원자적이라 부분 갱신이 의미 없고, 클라이언트 병합 로직도 사라진다.
4. **버전 필드 동봉.** `teamsVersion` 같은 단조 증가 값을 실어, 늦게 도착한 오래된 이벤트를 클라이언트가 버릴 수 있게 한다.

### 5-4. 재연결 안전성 (pingboard 원칙 재사용)

```mermaid
sequenceDiagram
    autonumber
    participant W as apps/web
    participant S as socket.io-client
    participant GW as MatchGateway
    participant API as GET /matches/:id/board

    W->>API: 화면 진입 시 board 스냅샷 1회
    W->>S: connect → emit match:join
    Note over S,GW: 💥 네트워크 끊김 / Render 콜드스타트
    loop 끊긴 동안
        GW-->>GW: attendance·teams·bracket emit → 전부 유실
        GW->>GW: 하지만 DB에는 모두 반영되어 있다 ✅
    end
    S->>GW: 자동 재연결 → connect 재발생
    S->>W: onConnect 콜백
    W->>API: board 스냅샷 재조회 (invalidateQueries)
    W->>S: emit match:join (룸 재가입)
    API-->>W: 투표·출석·팀분할·대진·MOM진행률 전부 최신
```

- **스냅샷 엔드포인트가 하나(`/matches/:id/board`)라서 복구 경로도 하나다.** 이벤트별로 복구 로직을 만들지 않는다.
- 소켓 이벤트는 **같은 캐시 키(`['match', matchId, 'board']`)의 부분 갱신**만 한다. 별도 상태를 만들면 스냅샷과 두 벌이 되어 불일치가 구조적으로 발생한다(pingboard SC-3에서 배운 것).
- 2차 안전망: TanStack Query `refetchOnWindowFocus`(기본 true).

---

## 6. 스케줄러 설계 (`@nestjs/schedule`)

| 잡                     | 주기           | 하는 일                                                           | 멱등성 보장                                                          |
| ---------------------- | -------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `ensureRegularMatches` | 매일 09:00 KST | 각 팀의 정기 일정으로 **향후 14일치 매치**를 생성                 | `UNIQUE(teamId, kickoffAt)` + `createMany({ skipDuplicates: true })` |
| `revealDueMomVotes`    | 매 1분         | `momStatus = 'OPEN'` 이고 `endedAt + 30분 ≤ now()` 인 매치를 개봉 | **조건부 UPDATE**로 상태 전이를 선점(아래)                           |

**개봉 경합 처리 (SC-13)** — 개봉 트리거가 두 개(스케줄러 / 마지막 투표 요청)라 반드시 경합한다.

```sql
-- 이 UPDATE가 1행을 반환한 요청만 "개봉 권한"을 얻는다. 나머지는 0행 → 아무것도 하지 않는다.
UPDATE matches SET mom_status = 'REVEALED', mom_revealed_at = now()
 WHERE id = $1 AND mom_status = 'OPEN'
 RETURNING id;
```

같은 트랜잭션 안에서 `MomAward`를 확정 저장하고, **커밋 후에만** `mom:revealed`를 1회 emit한다.
락을 따로 잡지 않고 **상태 전이 자체를 원자적 연산으로 만든 것**이 요점이다.

**타임존**: DB는 전부 `timestamptz`(UTC). 타임존이 필요한 곳은 **정기 일정 계산 한 곳뿐**이라 `Team.timezone`(기본 `Asia/Seoul`)을 두고 `date-fns` + `@date-fns/tz`의 `TZDate`로 변환한다. 지각 판정은 절대 시각 비교라 타임존이 개입하지 않는다.

---

## 7. 배포 아키텍처

```mermaid
graph LR
    U["사용자 / 면접관"] --> V["Vercel<br/>apps/web (SPA)"]
    V -- "REST (Bearer) + WebSocket" --> R["Render<br/>Docker · apps/api<br/>단일 인스턴스"]
    R -- "TCP + SSL" --> N[("Neon Postgres<br/>match-mate 전용 DB")]
    GH["GitHub Actions<br/>typecheck→lint→build→test"] --> V
    GH --> R
```

| 항목         | 설정                                                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 웹(Vercel)   | Root = 레포 루트, Build = `pnpm --filter @match-mate/shared build && pnpm --filter web build`, Output = `apps/web/dist` |
| API(Render)  | Docker. multi-stage 빌드에서 shared → api 순서로 빌드 후 `pnpm deploy --filter api --prod`로 런타임 이미지 최소화       |
| 마이그레이션 | 컨테이너 기동 시 자동 실행 **안 함**. 배포 후 `pnpm prisma migrate deploy`를 별도 커맨드로 실행(롤백 가능 상태 유지)    |
| DB(Neon)     | 앱은 **pooled 엔드포인트**(`DATABASE_URL`), 마이그레이션은 **direct 엔드포인트**(`DIRECT_URL`)                          |
| 시크릿       | `.env`는 절대 커밋 금지. 실제 값은 Vercel/Render 시크릿에만. `MOM_VOTE_SECRET`은 **특히** DB·레포 어디에도 없다         |
| CORS         | REST·소켓이 **같은 화이트리스트 배열**을 공유. `origin: true` 금지                                                      |
| 콜드스타트   | Render 무료 티어 스핀다운 → 첫 접속 지연. 5-4 스냅샷 복구가 그대로 커버하며, README에 "이게 실제로 필요한 이유"로 서술  |

**Prisma 7 주의점(구현 시 반드시 반영)** — v7부터 달라진 3가지:

1. `datasource`의 `url`을 스키마에 쓰지 않고 **`prisma.config.ts`** 에서 지정한다.
2. **드라이버 어댑터가 필수**다 → `@prisma/adapter-pg` + `pg`. `new PrismaClient({ adapter })`.
3. 클라이언트 생성기는 `prisma-client`(ESM 지원)이고 **출력 경로를 직접 지정**한다(예: `src/generated/prisma`, gitignore 대상).
   Neon TCP 드라이버를 쓰므로 linkstash-ai에서 겪은 **서버리스 HTTP 드라이버의 인터랙티브 트랜잭션 끊김 이슈는 해당 없다** — 일반 `$transaction`을 그대로 쓴다.

---

## 8. Phase 2 확장 (일부는 Phase 1.5로 승격, 2026-08-04 재검토)

> Phase 1 설계에 **이미 반영된 확장 지점**을 명시해, 나중에 API·스키마를 다시 뜯지 않게 한다. §8-1(RN 앱)은 제외 결정을 뒤집고 **지금 진행**하는 것으로 승격됐다 — 아래 표는 "Phase 1에서 준비해 둔 것"이 아니라 "지금 실제로 구현할 것"으로 갱신한다.

### 8-1. Expo React Native 앱 — **Phase 1.5, 완료 2026-08-04**

| 항목        | 설계                                                                                                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 토큰 저장   | `/auth/refresh`에 `X-Client-Type: mobile` 분기를 **다시 추가**한다(한 번 걷어냈던 게 YAGNI였을 뿐 지금은 실제로 필요해졌다) — 웹은 쿠키만, 모바일은 **바디로도** refresh를 내려줌. 앱은 `expo-secure-store`에 저장 |
| 코드 재사용 | `packages/shared`의 Zod 스키마·소켓 타입·알고리즘을 앱이 **세 번째 소비자**로 그대로 import(재구현 없음)                                                                                                           |
| 소켓        | `match:join` 인가 로직이 이미 서버에 있어 클라이언트만 붙이면 된다. F7 팀 채팅의 `team:{teamId}` 룸도 동일하게 재사용                                                                                              |
| 화면        | 매치 상세 `board` 스냅샷 1개로 전체 화면이 그려지므로 앱도 같은 계약을 쓴다                                                                                                                                        |
| 소셜 로그인 | F6(OAuth)도 웹과 동일한 백엔드 콜백을 쓴다 — 앱에서는 `expo-auth-session`으로 시스템 브라우저/인앱브라우저 플로우를 열고 콜백을 딥링크로 받는다                                                                    |

**RN(Expo) vs Flutter 판단**: 이 프로젝트는 `packages/shared`에 **TypeScript 순수 함수(밸런스 분할·대진 엔진)와 Zod 스키마**가 이미 있다. Flutter를 선택하면 이 자산을 Dart로 **한 번 더 구현**해야 하고, 그 순간 "같은 알고리즘이 두 언어에 존재"하는 최악의 유지보수 구조가 된다. 웹이 React이므로 컴포넌트 사고방식·상태 관리(TanStack Query·Zustand)도 그대로 옮겨간다. → **Expo RN 확정.**

**진행 순서 (실행 결과)**: 백엔드(F6 OAuth + F7 채팅) → 웹 프론트(OAuth 버튼 + 채팅 UI) → 모바일 인증 백엔드 확장(`X-Client-Type: mobile`, 딥링크 콜백) → Expo 앱 핵심 화면. 각 단계 전부 실제 실행 결과(빌드/테스트/브라우저·curl 직접 호출)로 검증 후 다음 단계로 넘어감.

**완성 범위**: 로그인(이메일/비번+데모버튼+OAuth3종)·회원가입(초대코드/새팀)·대시보드(다가오는 매치+개인 통계)·매치 상세 board(출석투표·체크인·팀분할·대진·MOM, 쓰기 액션 포함)·매치 목록(상태 필터)·랭킹(MOM+출석률)·팀 채팅(F7, 소켓 SC-19 재연결 공유)·건의함(ADMIN 상태변경)·팀관리+마이페이지(초대코드·정기일정·조끼·멤버 편집). 6개 탭 네비게이션(`@react-navigation`)으로 웹의 라우트 구조와 동일 계층을 이룬다.

**검증**: `expo start --web`+Playwright로 전 화면 실데이터 렌더·push/back 네비게이션 확인. **안드로이드 에뮬레이터(Pixel_7 AVD)를 headless로 실제 부팅해 Expo Go 설치 후 온디바이스로도 로그인→대시보드→매치상세(소켓 연결)까지 확인** — 1차 라운드에 남았던 "실기기 미검증" 한계를 해소함. iOS 시뮬레이터는 이 샌드박스에 없어 여전히 미검증.

### 8-2. 위치 기반 자동 출석 (지오펜싱)

**Phase 1에는 스키마·enum 자리를 미리 만들어두지 않는다** — 실제로 필요해지기 전까지는 값이 채워지지 않는 컬럼을 유지보수할 이유가 없다(YAGNI). 다만 확장 자체는 값싸다:

- 체크인 엔드포인트가 이미 **하나로 수렴**(`POST /matches/:id/checkin`)되어 있어, Phase 2 시작 시 `Match`에 `venueLat/venueLng/venueRadiusM` 컬럼 추가 + `CheckinSource` enum에 `GEOFENCE` 값 추가하는 마이그레이션 하나면 된다. 기존 `SELF`/`ADMIN` 분기는 안 건드림.
- 앱: `expo-location`의 백그라운드 지오펜싱으로 구장 반경 진입 시 `POST /matches/:id/checkin { source: 'GEOFENCE', lat, lng }` 호출.
- 서버 추가 작업(Phase 2): 좌표가 실제로 반경 안인지 **서버에서 재검증**(클라이언트 좌표는 위조 가능) + 킥오프 ±2시간 창 제한.

### 8-3. 구장 주소 → 좌표 변환 (카카오 로컬 API)

- 관리자가 구장 주소를 입력하면 카카오 로컬 API(주소 검색)로 좌표를 채운다.
- Phase 1에는 `venueAddress`만 입력받고 좌표는 비워 둔다 → **컬럼이 이미 있으므로 마이그레이션 없이** Phase 2에서 채우기만 하면 된다.
- 외부 API 규약: 서버가 호출(키 은닉), 주소→좌표 결과는 매치 행에 캐시해 재호출을 없앤다.

### 8-4. 회비 장부 — 방향 A/B/C — **A는 진행, 2026-08-04 재검토**

> 팀이 실제 쓰던 구글시트(선수×월 "ㅇ" 표시, 임원진 할인)를 대체하는 게 목표라 A를 제외 목록에서 뒤집었다. B/C는 여전히 제외.

| 방향  | 범위                                                                   | 스키마 영향                                                                                                             | 판단                                                |
| ----- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **A** | 월 회비 납부 체크만 (관리자가 수동 체크) — **진행**                    | `DuesPayment(teamId, userId, yearMonth, amount, paidAt)` 1테이블 + `Team.monthlyDuesAmount` + `User.duesOverrideAmount` | 가장 싸고 실사용 즉시 도움. SPEC F8 참고            |
| **B** | A + 매치별 참가비/지각 벌금 자동 부과 — 제외 유지                      | `DuesLedger(teamId, userId, matchId, kind, amount, memo)` 원장                                                          | 지각 판정(F1-6)이 이미 저장돼 있어 자동화 가능      |
| **C** | B + 잔액·정산 리포트(월별 수입/지출, 팀 잔고, 개인별 미납) — 제외 유지 | `DuesLedger` 집계 뷰 + 지출 항목(구장비 등) 추가                                                                        | 회계 성격이라 검증 비용이 큼. 실사용 반응 보고 결정 |

**Phase 1에서 미리 해 둔 것**: 지각 여부가 `AttendanceCheck.isLate`에 **당시 규칙 기준으로 확정 저장**되어 있다(F1-6). 나중에 규칙을 바꿔도 과거 벌금 근거가 흔들리지 않는다. B 방향으로 갈 때 이 컬럼이 그대로 근거가 된다.

**출석 현황표(그리드 뷰)**: 새 스키마 없이 기존 `AttendanceCheck`를 연도 단위로 집계만 한다 — 팀 구글시트의 이름×날짜 1/0 표와 동일한 시각 구조. 랭킹 페이지의 두 번째 뷰로 넣는다(SPEC 2-5e).

### 8-5. 그 외 확장 자리

- **다중 팀 소속**: Phase 1은 `User.teamId` 단일. 필요해지면 `TeamMember(userId, teamId, role)` 조인 테이블로 승격하고 JWT의 `teamId`를 "현재 선택 팀"으로 바꾼다(DATA-MODEL 7장에 마이그레이션 경로 기재).
- **Push 알림**: 미투표자 리마인더를 Expo Push로. `User.pushToken` 컬럼 추가만 하면 된다(Phase 1에는 만들지 않는다).
- **다중 인스턴스**: 소켓 팬아웃이 프로세스 로컬이므로 인스턴스를 늘리면 `@socket.io/redis-adapter`가 필요하다. 지금은 단일 인스턴스 전제.

### 8-6. 타팀 매치 게시판 (상대팀 구하기)

> "이번 주 검단 6:6 구합니다" 식으로 다른 풋살팀과 매치를 잡는 게시판. **지금 스코프엔 없음** — NFR-P(팀 격리)와 정반대 방향(팀 간에 보여야 함)이라 검증된 필요성이 확인된 뒤 별도 기능으로 추가한다.

- **지금 Match/Team 스키마는 그대로 둔다.** 이 기능은 `Match`를 고치는 게 아니라 **완전히 새로운 테이블**(예: `MatchListing(teamId, venue, dateTime, headcount, status)`)을 추가하는 방식으로 얹는다 — 기존 팀 관리·팀 나누기·대진 로직과 무관.
- **NFR-P 예외는 이 새 기능의 읽기 경로 하나에만 국한**시킨다. 지금 있는 팀 스코프 가드(모든 쿼리 `teamId` 필터)는 그대로 두고, `MatchListing` 목록 조회만 "다른 팀에도 보임"으로 의도적으로 예외 처리 — 기존 격리 로직 전체를 뜯어고치지 않는다.
- 매치 성사 후 실제로 두 팀이 만나는 것 자체는 이 앱 밖의 일(현장에서 조끼 색 등으로 구분)로 남겨두거나, 필요해지면 그때 `MatchListing`에 `matchedTeamId` 같은 필드를 추가하는 정도로 충분하다 — 지금 미리 만들 필요 없음.

---

## 9. 기술 선택 근거

| 결정                 | 선택                                | 근거                                                                                                                                            |
| -------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 모노레포             | **pnpm workspace** (turbo 없음)     | 웹·API·(Phase2 앱)이 알고리즘/스키마를 공유해야 한다. 패키지 3개에 캐시 오케스트레이터는 과설계                                                 |
| ORM                  | **Prisma**                          | 워크스페이스 균형(Prisma 1회 / TypeORM 2회 → 이번에 Prisma). 스키마 파일 하나로 ERD·마이그레이션·타입이 동기화돼 L 티어 스키마 규모에 유리      |
| 검증                 | **Zod (+ nestjs-zod)**              | CLAUDE.md가 Zod 통일을 지정. 프론트 폼·서버 입력·소켓 페이로드가 **같은 스키마 한 벌**을 쓰는 게 이 프로젝트의 공유 패키지 구조와 정확히 맞는다 |
| 알고리즘 위치        | **packages/shared 순수 함수**       | DB·소켓 없이 단독 테스트 가능해야 SC-1~SC-9를 자동 검증할 수 있다. 앱(Phase 2)이 오프라인 미리보기를 할 여지도 생긴다                           |
| 무작위               | **시드 PRNG만**                     | `Math.random()`을 쓰면 결과 재현이 불가능해져 테스트도 사후 검증도 못 한다. 추첨 결과에 시비가 붙었을 때 seed로 재현하는 게 실사용에서도 중요   |
| 최적화 기법          | **그리디 + hill-climbing**          | NP-hard 문제에 대해 "임계값 이하를 빠르게". 유전 알고리즘/시뮬레이티드 어닐링은 파라미터 튜닝 비용과 비결정성이 따라와 이 규모에 손해           |
| 대진 저장            | **결과 로그의 투영**                | 점수 정정이 특수 케이스가 아니라 기본 동작이 된다. 상태 누적 방식이었다면 정정마다 보정 코드를 짜야 한다                                        |
| MOM 익명화           | **HMAC(비밀키) 해시**               | 팀 인원이 30명 수준이라 **평문 해시는 무차별 대입으로 몇 ms 만에 역추적**된다. 키가 DB 밖(env)에 있어야 덤프만으로는 못 푼다                    |
| 소켓 룸              | `match:{matchId}` + 클라 이벤트 2개 | 팬아웃을 화면 단위로 축소. 대신 룸 가입 시 **팀 소속 인가**를 반드시 건다(SC-16). 쓰기는 여전히 REST 전용                                       |
| 스냅샷 엔드포인트    | **`/matches/:id/board` 단일**       | 복구 경로가 하나여야 재연결 로직이 단순해진다(pingboard에서 검증). 부수적으로 화면 진입 요청 수도 1회로 줄어든다                                |
| access 토큰 저장     | **메모리(Zustand)**                 | pingboard는 S 티어라 localStorage를 쓰고 트레이드오프를 명시했다. 여기는 실사용 서비스라 XSS 노출면을 줄인다. 새로고침 시 refresh 쿠키로 복원   |
| 통합 테스트          | **Testcontainers**                  | 팀 격리(SC-10)·unique 제약(SC-12)·조건부 UPDATE 경합(SC-13)은 **진짜 Postgres가 아니면 검증이 무의미**하다                                      |
| 피드백 게시판 실시간 | **안 붙인다**                       | 하루 몇 건짜리 데이터에 소켓은 순수 오버헤드. "실시간을 쓸 줄 안다"는 이미 다른 5개 이벤트가 증명한다                                           |
| Redis 어댑터         | **안 넣는다**                       | 단일 인스턴스 전제. 언제 필요해지는지만 README에 서술(pingboard와 동일 판단)                                                                    |

---

## 10. 알려진 한계 (README에도 그대로 적는다)

1. **단일 인스턴스 전용** — 수평 확장 시 소켓 브로드캐스트가 인스턴스를 넘지 못한다. Redis 어댑터 필요.
2. **팀 분할은 최적해가 아니다** — 임계값 기반 휴리스틱. 극단적 인원 구성(예: S 등급 1명 + C 등급 17명)에서는 표준편차 목표를 못 맞출 수 있고, 그때는 `converged: false`와 실제 지표를 화면에 그대로 노출한다(숨기지 않는다).
3. **MOM 익명성의 잔여 위험** — DB **와** 서버 환경변수를 동시에 가진 사람은 해시를 재계산할 수 있다(키 있는 해시의 본질적 한계). 또한 투표 시각의 타이밍 상관으로 소규모 인원에서는 추측 여지가 남는다. 그래서 개별 투표 행을 어떤 API로도 노출하지 않고, 총 투표 5건 미만이면 분포를 감춘다.
4. **레이팅은 사람이 매긴다** — 알고리즘은 입력의 품질을 넘어설 수 없다. 자동 레이팅(경기 결과 기반 Elo)은 다음 단계 후보이며, 승률 요인이 그 방향의 축소판이다.
5. **용병(게스트) 데이터의 한계** — 계정이 없어 승률·출석률 이력이 없다. 기본 등급 B로 시작하며 관리자가 조정한다. MOM 투표 대상에도 포함되지 않는다.
6. **JWT의 `teamId`/`role` 지연** — 권한 변경이 최대 15분간 반영되지 않는다(access 수명). 즉시 반영이 필요해지면 토큰 블랙리스트 또는 요청 시 재조회가 필요하다.
