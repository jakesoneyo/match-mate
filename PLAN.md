# MATCH MATE — PLAN

> **L 티어 (2~3일) · Phase 1(웹 + 백엔드)만.** Phase 2(RN 앱·지오펜싱·회비 장부)는 ARCHITECTURE 8장 기록으로 끝이며 **여기 작업 항목에 없다.**
> 작업은 **큰 덩어리 5개**로만 쪼갠다. 각 덩어리는 `implementer`(Sonnet) 서브에이전트가 한 번에 받아 처음부터 끝까지 완주할 수 있는 단위다.
> 잘게 쪼개면 콜드스타트 오버헤드가 실제 작업량을 넘는다.

| 덩어리 | 범위                                                  | 담당             | 예상   | 사람 게이트      |
| ------ | ----------------------------------------------------- | ---------------- | ------ | ---------------- |
| **0**  | 사전 준비 (Neon DB · 레포 · 워크스페이스)             | 메인 세션        | 30분   | –                |
| **A**  | `packages/shared` — **알고리즘 TDD 전량**             | implementer      | 3~3.5h | –                |
| **B**  | API ① 인프라·인증·팀·매치·출석·소켓·보드              | implementer      | 4~4.5h | –                |
| **C**  | API ② 분할·대진·MOM·랭킹·피드백·시드·테스트·Docker·CI | implementer      | 4~4.5h | –                |
| **–**  | 디자인 시안 A/B                                       | 메인 세션 + 사람 | 20분   | ✅ **시안 선택** |
| **D**  | 웹 프론트엔드 전체                                    | implementer      | 5~5.5h | –                |
| **E**  | QA · 문서 · 배포                                      | 메인 세션        | 2h     | ✅ **배포 승인** |

**순서의 이유**: 알고리즘(A)이 먼저 완성돼 있어야 B/C가 그걸 "호출만" 하면 된다.
알고리즘을 서비스 안에서 같이 짜면 DB 없이 테스트할 수 없게 되고, 이 프로젝트의 어필 포인트(SC-1~SC-9 자동 검증)가 통째로 사라진다.

---

## 덩어리 0 — 사전 준비 (메인 세션, implementer 아님)

1. Neon에 **`match-mate` 전용 DB** 생성 → pooled `DATABASE_URL` + direct `DIRECT_URL` 확보
2. `git init` + GitHub 레포 `jakesoneyo/match-mate`. `.gitignore`에 `.env`, `apps/api/src/generated/` 포함 확인
3. 워크스페이스 스캐폴딩: `pnpm-workspace.yaml`(`apps/*`, `packages/*`), 루트 `package.json` 스크립트(`build` / `test` / `typecheck` / `lint`)
4. `apps/api/.env.example`

   ```
   DATABASE_URL= / DIRECT_URL= / JWT_SECRET= / JWT_ACCESS_TTL=15m / REFRESH_TTL_DAYS=14
   MOM_VOTE_SECRET=          # ⭐ MOM 익명화 HMAC 키. 절대 커밋·DB 저장 금지
   CORS_ORIGINS=http://localhost:5173
   PORT=3000 / TZ=UTC
   ```

5. `apps/web/.env.example`: `VITE_API_URL`

> **`.env`는 절대 커밋하지 않는다.** 실제 값은 로컬 파일 + Vercel/Render 시크릿에만.
> `MOM_VOTE_SECRET`이 유출되면 익명성이 깨진다 — 다른 시크릿보다 한 단계 더 조심히 다룬다.

---

## 덩어리 A — `packages/shared` 알고리즘 (implementer 1회 위임) ⭐

**목표: DB도 서버도 없이 `pnpm --filter shared test`만으로 SPEC SC-1 ~ SC-9가 전부 통과하는 상태.**
**진행 방식은 TDD다.** 테스트를 먼저 쓰고 구현한다 — 알고리즘은 "돌아가는 것"과 "옳은 것"의 차이가 눈으로 안 보이기 때문이다.

### A-1. 패키지 뼈대 (25분)

- `packages/shared` 생성. 빌드는 **tsup**(ESM + CJS + `.d.ts`), 테스트는 **Vitest**
  - CJS/ESM 둘 다 뽑는 이유: NestJS(CJS)와 Vite(ESM)가 동시에 소비한다. 한 포맷만 뽑으면 반드시 한쪽이 깨진다
- `package.json` name = `@match-mate/shared`, `exports` 필드 설정, `"sideEffects": false`
- `src/types.ts` — `Squad` / `Position` / `Rating` / `VoteStatus` / `CheckinSource` / `MatchStatus` / `MomStatus`
- `src/constants.ts` — **알고리즘 상수 전량**(매직 넘버 금지)
  ```ts
  RATING_POINT = { S: 90, A: 75, B: 60, C: 45 };
  ((W_RATING = 0.7), (W_WIN = 0.2), (W_ATTENDANCE = 0.1));
  ((WIN_PRIOR_GAMES = 3), (ATT_PRIOR_MATCHES = 2)); // 축소추정 사전값
  ((POSITION_PENALTY_WEIGHT = 1.5), (GK_PENALTY = 10));
  ((TARGET_POWER_STD = 2.0), (MAX_SWAP_ITERATIONS = 200));
  ((MIN_PLAYERS = 10), (THREE_TEAM_MIN = 15), (THREE_TEAM_MAX = 18));
  ((STATS_WINDOW_MATCHES = 8), (MOM_MIN_VOTES_FOR_DISTRIBUTION = 5));
  ```
- `src/rng.ts` — **mulberry32** 시드 PRNG + `seededShuffle`. **`Math.random()`은 이 패키지 어디에도 없다**

### A-2. 전력 산출 + 팀 수 판단 (35분)

- `balance/power.ts` — `calcPlayerPower({ rating, wins, games, attended, opportunities })`
  - 축소추정: `winRate = (wins + 3*0.5) / (games + 3)`, `attRate = (attended + 2*0.5) / (opportunities + 2)`
  - **왜 축소추정인가를 JSDoc에 남긴다**: 1승 0패 신입이 승률 100%로 +20점 부풀려지는 걸 막는 베이지안 사전분포의 최단 형태
- `balance/team-count.ts` — `decideTeamCount(n)`: `<10` → `{ ok: false, reason: 'NOT_ENOUGH_PLAYERS' }`, `10~14` → 2, `15~18` → 3, `>18` → 3 + `overflow`
- **테스트**: 경계값(9/10/14/15/18/19), 표본 0경기 신입이 중앙값 근처인지, 같은 레이팅 내 폼 차이가 순서를 가르는지, **레이팅 격차(31.5)가 폼 합보다 큰지**(가중치 설계 불변식)

### A-3. 비용 함수 + 분할 알고리즘 ⭐ (75분, 이 덩어리의 심장)

- `balance/cost.ts` — `cost = powerStd + 1.5 * positionPenalty + gkPenalty`
  - `powerStd`는 **팀 합이 아니라 팀 평균**의 표본표준편차 (근거: ARCHITECTURE 4-2)
- `balance/split.ts` — `splitTeams(players, { teamCount, seed })`
  1. GK 선배정(전력순 라운드로빈, GK 부족 시 `needsTemporaryKeeper` 플래그 — **예외를 던지지 않는다**)
  2. 나머지 전력 내림차순 정렬(동점은 `seededShuffle`)
  3. 스네이크 드래프트(1→2→3→3→2→1)
  4. **hill-climbing**: 모든 1:1 스왑 후보 평가 → 비용을 가장 많이 낮추는 스왑 적용 → 반복
     - 종료: 개선 스왑 없음 / `powerStd ≤ 2.0` / 200회 초과
     - 동점 스왑은 `(costDelta, idA, idB)` 사전순 — **결정론의 근거**
     - GK 하드 제약을 깨는 스왑은 후보에서 제외
  5. 반환: `{ squads, metrics: { powerStd, cost, iterations, converged, baselineStd, improvementPct } }`
     - `baselineStd` = 3단계 직후(hill-climbing 전) 값 → **개선율을 알고리즘이 직접 계산해 돌려준다**(SC-2)
- **테스트 (SC-1 ~ SC-6)**
  - 시드 고정 100케이스 프로퍼티 테스트: 전부 `powerStd ≤ 2.0`(SC-1)
  - 벤치: baseline vs 최종 비용 평균 개선율을 **콘솔에 수치로 출력**(SC-2) → README에 그대로 붙인다
  - GK ≥ 팀 수면 전 팀 GK 1명 이상 / GK 부족이면 플래그만 서고 던지지 않음(SC-3)
  - 팀 인원 차 ≤ 1 불변식(SC-4)
  - 같은 입력·같은 seed 1000회 → 결과 완전 동일 / seed 변경 시 달라짐(SC-5)
  - 18명 p95 < 50ms(SC-6)
  - 게스트 포함 케이스(`kind: 'GUEST'`)도 동일하게 동작

### A-4. 대진 엔진 ⭐ (55분)

- `bracket/rules.ts` — 순위 산정(승3·무1·패0 → 득실 → 다득점 → 라벨), 무승부 시 "패자 = 원정" 규칙
- `bracket/schedule.ts` — `generateSchedule(results, { squadCount, openingPair })` → `{ games, nextGame, standings }`
  - 사이클 1: `openingPair` → `패자 vs 나머지` → `승자 vs 나머지`
  - 사이클 2+: `1위 vs 2위` → `패자 vs 3위` → `승자 vs 3위`
  - 2팀 모드: `A vs B` 반복
  - **입력은 결과 로그뿐**. 함수는 이전 호출 결과를 기억하지 않는다(투영 방식 · ARCHITECTURE 4-4)
- **테스트 (SC-7 ~ SC-9)**
  - G1~G3 룰북 일치 + 3경기 후 전원 2경기·1휴식(SC-7)
  - G2 승자를 반대로 바꿔 재계산 → G3 이후 전부 재생성 / 같은 로그 2회 계산 시 동일(SC-8 멱등성)
  - 12경기(4사이클) 시뮬레이션: 출전 수 편차 ≤ 1, 연속 3경기 휴식 팀 없음(SC-9)
  - 무승부만 나오는 시퀀스에서도 결정론 유지

### A-5. Zod 스키마 + 소켓 이벤트 타입 (30분)

- `schemas/` — auth · team · match · attendance · split · bracket · mom · feedback (API.md의 스키마 그대로)
  - **`loginSchema`에만** `z.union([z.literal('admin'), z.string().email()])`. `registerSchema`는 순수 `z.string().email()` — 절대 예외 없음
  - `checkinSchema`는 `discriminatedUnion('source')`로 `SELF` / `ADMIN`. `GEOFENCE`는 Phase 2 시작 시 분기 추가(지금 만들지 않음)
- `socket-events.ts` — 이벤트명 상수 + payload 타입 6종(서버→클라) + 2종(클라→서버). 서버·클라가 같은 소스를 import

### A 완료 조건 (implementer가 스스로 확인)

- [ ] `pnpm --filter @match-mate/shared test` 전부 통과, SC-1~SC-9 대응 테스트가 파일명·테스트명으로 식별된다
- [ ] 벤치가 **개선율 수치**를 출력한다(SC-2 산출물)
- [ ] `pnpm --filter @match-mate/shared build` → `dist/`에 ESM·CJS·`.d.ts` 3종
- [ ] 패키지 전체에 `Math.random()` / `Date.now()` / `import { PrismaClient }` **0회**(grep으로 확인)

---

## 덩어리 B — API ① 인프라·인증·팀·매치·출석·소켓 (implementer 1회 위임)

**목표: `pnpm --filter api start:dev` 후 curl만으로 회원가입→로그인→매치 생성→투표→체크인→보드 조회가 되고, `wscat`으로 소켓 인증·룸 인가가 확인되는 상태.**

### B-1. 뼈대 + Prisma 7 (60분)

- `nest new apps/api`. 패키지: `@nestjs/config @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt @nestjs/swagger nestjs-zod zod @nestjs/websockets @nestjs/platform-socket.io socket.io @nestjs/schedule cookie-parser prisma @prisma/client @prisma/adapter-pg pg date-fns @date-fns/tz`
- **Prisma 7 설정 (v6와 다르니 주의)**
  - `prisma.config.ts`에서 `datasource.url` / `directUrl` 지정 (스키마의 `datasource`에는 url을 쓰지 않는다)
  - generator = `prisma-client`, `output = "../src/generated/prisma"` (gitignore)
  - `PrismaService`에서 **드라이버 어댑터 필수**: `new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 5 }) })`
- `main.ts`: 전역 `ZodValidationPipe`, **CORS 화이트리스트**(`origin: true` 금지, `credentials: true`), `cookie-parser`, Swagger `/docs`, 전역 예외 필터(API.md 2-1 형태)
- `health` 모듈: `GET /health`(DB ping 포함)

### B-2. 스키마 + 마이그레이션 (50분)

- `prisma/schema.prisma` — DATA-MODEL 2장 **그대로**(모델 12개 · enum 10개 · 인덱스 I1~I20)
- `migrate dev --name init` → **생성 SQL을 직접 열어 검토**(예기치 않은 DROP 확인)
- 두 번째 마이그레이션에 **수기 SQL** 추가 (Prisma 문법으로 표현 불가 · DATA-MODEL 5-1)
  - MOM 개봉 스케줄러용 **부분 인덱스** `matches (ended_at) WHERE mom_status = 'OPEN'`
  - `team_assignments` **XOR CHECK**(user_id ↔ guest_id)
  - `attendance_votes.guest_count` 범위 CHECK
- 빈 DB에 `migrate deploy` 한 번으로 통째로 서는지 확인

### B-3. Auth (75분)

- `POST /auth/register`(초대코드 합류 ↔ 새 팀 생성 배타) / `login` / `refresh` / `logout` / `GET /auth/me`
- bcrypt cost 10, JWT payload `{ sub, teamId, role }`, access 15분
- **Refresh 회전 + 재사용 탐지**(ARCHITECTURE 3-2)
  - 저장은 `sha256(token)`, `familyId`로 계보 관리, revoked 토큰 재제시 → **패밀리 전체 폐기 + 401**
  - 웹: `httpOnly; Secure; SameSite=None; Path=/auth` 쿠키 / 모바일: 바디 반환 — **`X-Client-Type` 헤더로 분기, 헤더 없으면 400**(CSRF 방어)
- `JwtStrategy` · `JwtAuthGuard` · `RolesGuard` · `@CurrentUser()` · `@Roles('ADMIN')`
- **데모 계정 예외는 `loginSchema` 한 곳에만.** `registerSchema`·프로필 수정에는 절대 없음
- 새 팀 생성 시 초대코드(8자, 혼동 문자 제외) + 조끼 색 기본 3세트 + 생성자 ADMIN을 **한 트랜잭션**으로

### B-4. Teams + Matches + 스케줄러 (70분)

- `GET/PATCH /teams/me`, `POST /teams/me/invite-code`, `PUT /teams/me/jerseys`, `GET /teams/me/members`, `PATCH /teams/me/members/:userId`
  - 멤버 목록의 `recent`는 **배치 집계 2쿼리**(DATA-MODEL 6-2) — 여기서 N+1을 만들면 나중에 분할에서도 반복된다
  - 마지막 ADMIN이 자기 권한을 내리는 요청은 422 `LAST_ADMIN`
- `GET/POST/PATCH /matches`, `PATCH /matches/:id/status`
  - `FINISHED` 전이 시 `endedAt` + `momStatus = OPEN` 동시 설정 → `mom:progress` emit
- **`GET /matches/:id/board`** ⭐ — API.md 5장 응답 그대로. **쿼리 6개 고정**(DATA-MODEL 6-1), 카운트·순위·다음경기는 `@match-mate/shared` 순수 함수로 계산
- **팀 격리 규약 적용**: 팀 스코프 모델에 `findUnique({ where: { id } })` 금지. 전부 `findFirst`(+`teamId`) / `updateMany`(+`teamId`), 없으면 **404**
- `@nestjs/schedule` — `ensureRegularMatches` 매일 09:00 KST, 향후 14일치. `createMany({ skipDuplicates: true })` + `UNIQUE(teamId, kickoffAt)`로 멱등(SC-20)

### B-5. Attendance + 소켓 게이트웨이 (75분)

- `PUT /matches/:id/vote` — 트랜잭션 안에서 vote upsert + **MatchGuest 행 수 동기화**, 커밋 후 `attendance:updated`
- `GET /matches/:id/non-voters`(🛡), `PATCH /matches/:id/guests/:guestId`(🛡)
- `POST /matches/:id/checkin` — `discriminatedUnion` 2소스(`SELF`/`ADMIN`)가 **한 엔드포인트로 수렴**
  - `ADMIN` 소스는 ADMIN만(아니면 403)
  - **지각 판정을 체크 시점에 계산해 저장**, 중복 체크는 200 멱등
- `DELETE /matches/:id/checkin/:userId`(🛡) — MOM 투표가 이미 있으면 응답에 `warning: 'MOM_VOTE_EXISTS'`
- **`MatchGateway`**
  - `afterInit(server)` → `server.use()` JWT 미들웨어. 실패 시 `next(new Error('UNAUTHORIZED'))` — **`handleConnection`에서 disconnect 하지 않는다**(무한 재연결 방지 · SC-19)
  - `handleConnection`: `socket.data = { userId, teamId, role }` + `team:{teamId}` join
  - `@SubscribeMessage('match:join')`: Zod 검증 → **매치가 내 팀 것인지 DB 확인** → 아니면 `{ ok: false }`로 ack하고 **룸에 넣지 않는다**(SC-16)
  - emit 헬퍼 6종(이벤트명·payload 타입은 `@match-mate/shared`에서 import)
  - CORS는 REST와 **같은 화이트리스트 배열**을 공유
- **emit은 전부 트랜잭션 커밋 이후.** emit 실패가 HTTP 응답을 실패시키지 않도록 방어

### B 완료 조건

- [ ] 빈 DB에 `migrate deploy` 1회로 스키마 완성(부분 인덱스·CHECK 포함)
- [ ] curl: 팀 생성 가입 → 로그인 → 매치 생성 → 투표(용병 1) → 체크인 → `GET /board`에 전부 반영
- [ ] 다른 팀 계정으로 그 매치 id 호출 시 **404**
- [ ] `wscat`: 토큰 없이 연결 → `connect_error` / 남의 팀 matchId로 `match:join` → `{ ok:false }`
- [ ] 스케줄러를 수동 트리거해 두 번 돌려도 매치가 중복 생성되지 않는다

---

## 덩어리 C — API ② 분할·대진·MOM·랭킹·피드백 + 시드·테스트·Docker·CI (implementer 1회 위임)

**목표: 백엔드 기능 완료 + Testcontainers 통합 테스트 통과 + CI 초록 + 시드로 완성된 데모 데이터.**

### C-1. Team Split 연동 (60분)

- `PlayerStatsRepository.loadStats(teamId, userIds, window)` — **`$queryRaw` 2쿼리**(DATA-MODEL 6-2). 파라미터 바인딩만 사용(문자열 결합 금지)
- `POST /matches/:id/team-split`(🛡) — API.md 7장 순서 그대로
  - 확정 인원 수집 → 통계 배치 로드 → **shared 순수 함수 호출** → 트랜잭션(전량 삭제 후 재생성 + `teamsVersion++` + `splitSeed`) → 커밋 후 `teams:assigned` 1회
  - `n < 10`은 422 `NOT_ENOUGH_PLAYERS`, `converged: false`는 **에러가 아니라 지표 그대로 반환**
- `PATCH /matches/:id/team-split/swap`(🛡) — 두 대상 스쿼드 교환 + **지표 재계산** + `teamsVersion++` + emit
- 서비스에는 계산식이 한 줄도 없어야 한다. 있으면 A 덩어리로 되돌린다

### C-2. Bracket 연동 (45분)

- `POST /matches/:id/bracket/draw`(🛡) — 시드 생성·저장 후 `seededShuffle`로 오프닝 페어 결정. 분할 없으면 422, 진행 중이면 409
- `PUT /matches/:id/bracket/games/:gameNo/result`(🛡) — **결과 저장 → `generateSchedule` 재계산 → 이후 행 대조**를 한 트랜잭션으로(API.md 참고). 미진행 행은 삭제 후 재생성, **이미 스코어가 있는데 조합이 바뀐 행은 삭제하지 않고 `needsReview=true`만 세팅**. 커밋 후 `bracket:updated`(전체 스냅샷, `needsReview` 포함)
- `GET /matches/:id/bracket`

### C-3. MOM (60분)

- `MomHashService` — `HMAC-SHA256(MOM_VOTE_SECRET, `${matchId}:${userId}`)`. **키는 env에서만, DB·로그·응답 어디에도 노출 금지**
- `POST /matches/:id/mom/vote` — 자격 검사(출석 체크 존재 · 본인 아님 · 대상도 출석자) → 삽입, `23505`면 409 `ALREADY_VOTED` → 커밋 후 `mom:progress`(투표 수만) → 전원 완료면 즉시 `tryReveal`
- `tryReveal(matchId)` — **조건부 UPDATE로 선점**(`WHERE mom_status='OPEN'`), 1행일 때만 집계 + `MomAward` 생성 + 커밋 후 `mom:revealed` 1회(SC-13). 동점은 공동 수상, 투표 0건은 `SKIPPED`
- `@nestjs/schedule` 매 1분 `revealDueMomVotes` — 같은 `tryReveal` 재사용(부분 인덱스가 이 쿼리를 받는다)
- `GET /matches/:id/mom` — 개봉 전엔 진행률만, 개봉 후 **총 투표 5건 미만이면 `distribution: null`**(NFR-P6)

### C-4. Rankings + Feedback (40분)

- `GET /rankings/mom?month=`(`groupBy` 1회 + 유저 조회 1회), `GET /rankings/attendance?from=&to=`
- `GET/POST /feedback` — **팀원 전체(ADMIN/MEMBER 무관) 조회 가능**(F5-1, 조회 제한 없음), `PATCH /feedback/:id/status`(🛡, 해당 팀 `Role=ADMIN`만) — **소켓 없음**(F5-3)
- `POST /app-feedback` — 로그인한 아무 팀원이나 호출 가능한 **쓰기 전용** 엔드포인트(F5-4). `AppFeedback` 테이블에 저장만 하고 GET은 만들지 않는다(개발자가 DB 직접 확인)

### C-5. 시드 스크립트 ⭐ (40분)

`apps/api/scripts/seed-admin.ts` — DATA-MODEL 5-4 그대로, **멱등**.

- `email='admin'` 있으면 전부 스킵
- **데모 팀**(`isDemo: true`, 초대코드 `DEMO0000`) + `admin`/`admin`(ADMIN, bcrypt 정상 해시) + **가짜 팀원 17명**(GOLEIRO 3명 포함, 실제 팀원 이름 0명)
- 조끼 색 3종
- 샘플 매치 3개: **지난 매치**(출석·3팀 분할·6경기 결과·MOM 개봉 완료) / **다가오는 매치**(투표 일부) / **다음 주 매치**(투표 0)
- 피드백 3건(NEW / IN_PROGRESS / DONE)
- `--reset` 플래그는 **`isDemo = true` 조건이 쿼리에 물리적으로 들어간다** — 실제 팀은 절대 지워지지 않는다
- 실행: `pnpm --filter api seed`. **CI에서는 실행하지 않는다**

### C-6. 테스트 · Docker · CI (75분)

**단위 테스트 (Prisma 목)** — 서비스 규칙 검증

1. `attendance.service.spec.ts` — 지각 판정 경계값(유예 정확히 5분), 게스트 행 동기화(증가·감소·`GOING` 해제 시 전량 삭제)
2. `mom.service.spec.ts` — 자격 검사 3종, 해시에 `matchId`가 섞이는지(같은 유저·다른 매치 → 다른 해시)
3. `bracket.service.spec.ts` — 정정 시 미진행 행 재생성 범위 + **이미 스코어 있는 행의 조합이 어긋나면 삭제 대신 `needsReview=true`가 세팅되는지**(F3-6) + **매치가 FINISHED/CANCELED면 새 프런티어를 생성하지 않는지**

**통합 테스트 (Testcontainers Postgres)** — L 티어 필수. **진짜 DB가 아니면 의미 없는 것들만** 여기 둔다

1. `team-isolation.int-spec.ts` — 팀 2개 시드 → 팀 A 토큰으로 팀 B의 match/member/feedback id 전부 호출 → **전부 404**(SC-10)
2. `mom-anonymity.int-spec.ts` — 투표 후 `mom_votes`에 `user_id` 컬럼이 없고 target 외 FK가 없음, **동시 2요청 시 1건만 성공(409)**(SC-11·SC-12)
3. `mom-reveal-race.int-spec.ts` — 스케줄러 호출과 마지막 투표를 동시에 → `MomAward` 1세트, emit 1회(SC-13)
4. `auth-refresh.int-spec.ts` — 회전 성공 / 재사용 시 **패밀리 전체 무효화 + 401**(SC-14) / `X-Client-Type` 없으면 400
5. `regular-match-scheduler.int-spec.ts` — 두 번 실행해도 중복 없음(SC-20)
6. `board-query-count.int-spec.ts` — 인원 6명·18명 두 경우의 **쿼리 수가 동일**(Prisma `$on('query')` 카운트, SC-21)

**Docker** — multi-stage, `node:22-alpine`, pnpm

- 빌드 스테이지에서 `pnpm install --frozen-lockfile` → `shared` 빌드 → `api` 빌드 → `pnpm deploy --filter api --prod`로 런타임 이미지 최소화
- `prisma generate`가 빌드 스테이지에 포함되는지 확인(생성 코드는 커밋하지 않으므로)
- **마이그레이션은 컨테이너 기동 시 실행하지 않는다** — 별도 릴리스 커맨드

**CI** (`.github/workflows/ci.yml`)

- `typecheck → lint → shared build → shared test → api build → api unit test → api integration test(Testcontainers) → web build`
- 시드는 CI에서 실행하지 않는다. 시크릿은 GitHub Secrets

### C 완료 조건

- [ ] `pnpm test` 전부 통과(단위 3 + 통합 6 스위트)
- [ ] `/docs`에 30개 안팎 엔드포인트 전부 노출, 요청/응답 스키마가 Zod에서 생성됨
- [ ] `pnpm --filter api seed` 후 데모 팀에 완성된 지난 매치(분할·대진·MOM)가 들어 있다
- [ ] Docker 이미지 빌드 성공 + 컨테이너에서 `/health` 200
- [ ] CI 초록

---

## 사람 게이트 ① — 디자인 시안 선택 (덩어리 D 전)

메인 세션이 `design-taste-frontend` 계열 스킬로 시안 2~3개 제시 → 사람이 A/B 선택.
**선택 기준**: 매치 상세 화면에서 **① 팀 분할 결과(조끼 색 카드)** 와 **② 다음 경기 대진**이 한눈에 들어오는가.
이 두 개가 이 앱의 주인공이고, 구장에서 **폰을 들고 서서 보는 화면**이라 대비·글자 크기가 특히 중요하다.

---

## 덩어리 D — 웹 프론트엔드 전체 (implementer 1회 위임)

**목표: 브라우저 2개로 SC-17·SC-18을 육안 확인할 수 있고, 데모 로그인으로 완성된 화면이 뜨는 상태.**

### D-1. 뼈대 + 인증 (75분)

- `apps/web`: Vite + React + TS, Tailwind v4(`@tailwindcss/vite`), react-router, zustand, @tanstack/react-query, axios, zod, lucide-react, recharts, socket.io-client
- `lib/api.ts` — axios 인스턴스(`withCredentials: true`), **access 토큰은 메모리에서 주입**
  - 401 인터셉터 → `POST /auth/refresh`(헤더 `X-Client-Type: web`) 1회 재시도 → 실패 시 로그아웃. **재시도 중복 요청은 단일 프라미스로 합친다**(동시 401 폭주 방지)
- `stores/auth.store.ts` — accessToken은 **메모리에만**(localStorage 아님). 새로고침 시 앱 부팅에서 refresh 1회로 복원
- 로그인/회원가입(초대코드 ↔ 새 팀 생성 토글) + 보호 라우트
- **데모 버튼**: 문구 **"회원가입 없이 둘러보기"**, 보조 안내 **"회원가입 없이 체험해 볼 수 있습니다."** — 눈에 띄게, 원클릭 `admin`/`admin` 로그인

### D-2. 대시보드 + 매치 상세 골격 + 소켓 훅 ⭐ (90분)

- `hooks/useMatchBoard.ts` — `GET /matches/:id/board`, 캐시 키 `['match', id, 'board']`
- `hooks/useMatchSocket.ts` — **이 프로젝트 프론트의 핵심**
  - `connect` → `emit('match:join')` + `invalidateQueries(['match', id, 'board'])` ← SC-18의 전부
  - `attendance:updated` / `checkin:updated` → 캐시의 해당 **섹션만** 교체
  - `teams:assigned` → `teamsVersion`이 캐시보다 클 때만 반영(늦은 이벤트 폐기)
  - `bracket:updated` / `mom:progress` / `mom:revealed` → 해당 섹션 교체
  - `connect_error` → `socket.active === false`면 refresh 시도 후 소켓 재생성. **무한 재시도 금지**
  - 언마운트 시 `match:leave` + 리스너 해제
- 대시보드: 다가오는 매치 카드(내 투표 상태·현재 인원), 이번 달 내 출석률·MOM(Recharts 간단 차트)
- 매치 상세 레이아웃: 헤더(킥오프·구장·상태·연결 상태 배지) + 5개 섹션
- **매치 목록 페이지**(신규, D-2 범위에 원래 빠져있던 항목 — 새 백엔드 불필요, `GET /matches` 이미 존재): 네비게이션에 "매치" 탭 추가 → 기간·상태 필터로 지난 매치·다가오는 매치를 리스트로. 각 행 클릭 시 이미 만들어진 매치 상세 페이지로 이동. 지금은 대시보드의 "다가오는 매치" 카드 하나만 있어서 지난 매치를 볼 방법이 없었다
- **마이페이지**(신규, 새 백엔드 불필요, `GET /auth/me` 이미 존재): 네비게이션에 "마이페이지" 링크 추가 → 이름·이메일·레이팅·포지션·역할·소속팀 표시 + 로그아웃 버튼. 개인 통계(출석률·MOM)는 이미 대시보드에 있으므로 중복으로 다시 만들지 않는다

### D-3. 참석/출석 섹션 (60분)

- 투표 패널: 3택 + 용병 수 스테퍼, 낙관적 업데이트 없이 **서버 응답/소켓 이벤트로만 갱신**(카운트 어긋남 방지)
- 참석 현황: 참석/불참/미정/미투표 그룹 + 총원(용병 포함) 배지
- 미투표자 패널(ADMIN)
- 출석 체크: 본인 버튼 + ADMIN 명단 대리 체크 토글, **지각은 서버 판정값 그대로 표시**

### D-4. 팀 분할 + 대진 섹션 ⭐ (90분)

- 팀 나누기 버튼(ADMIN) → 결과 카드 3장(조끼 색 배경, 팀 평균 전력, GK 표시)
- **밸런스 지표 노출**: `powerStd`, `개선율(baseline 대비)`, `converged` — 숫자를 숨기지 않는다. `converged: false`면 안내 문구
- "다시 나누기"(새 seed) / 두 명 선택 후 **수동 스왑** → 지표 즉시 재계산 표시
- 대진표: 오프닝 추첨 버튼(ADMIN) → 경기 카드 리스트(**다음 경기 강조**) + 스코어 입력(ADMIN) + 순위표
- **점수 정정 UX**: 지난 경기 점수를 고치면 이후 경기가 재계산된다는 것을 화면에서 명확히 알린다(이게 데모 GIF ②)

### D-5. MOM + 랭킹 + 피드백 + 팀 관리 (75분)

- MOM 패널: 진행률 바(`votedCount / eligibleCount`), 투표 모달(출석자 목록, 본인 제외), 투표 후 **"완료" 상태만** 표시
- 개봉 결과 카드: 수상자(공동 수상 포함), 총 투표수, 분포(5건 이상일 때만)
- 랭킹 페이지(월간 MOM · 출석률), 피드백 페이지(목록·작성·상태 변경, **팀원 전체 조회**·ADMIN만 상태 변경)
- 팀 관리 페이지: 멤버 레이팅·포지션·권한 편집(ADMIN), 초대코드 복사·재발급, 조끼 색 설정, 정기 일정 설정
- **앱 피드백(F5-4)**: 위 팀내 건의함과 별개로, 네비게이션 하단/설정 메뉴에 작은 "앱에 대한 의견 보내기" 링크 하나 → 텍스트 입력 모달 → `POST /app-feedback` → 제출 완료 토스트. 목록 화면 없음(쓰기 전용)

### D 완료 조건

- [ ] 데모 버튼 원클릭 로그인 → 지난 매치에 분할·대진·MOM이 채워진 완성 화면
- [ ] 브라우저 2개로 SC-17(투표 시 1초 내 반영) 확인
- [ ] DevTools Offline 토글로 SC-18 확인(오프라인 중 투표·체크인·분할 → 복구 시 전부 반영)
- [ ] 팀 나누기 → 지표·조끼 색 카드 정상, 스코어 입력 → 다음 경기 자동 생성
- [ ] `pnpm --filter web build` 통과, 콘솔 에러 0

---

## 덩어리 E — QA · 문서 · 배포 (메인 세션)

### E-1. SC 시나리오 QA (45분)

SPEC 4장 SC-1 ~ SC-21을 순서대로 실제 수행하고 결과를 기록. 자동화된 것(SC-1~SC-14, SC-16, SC-20, SC-21)은 테스트 로그로 대체하고, **육안 항목(SC-15·SC-17·SC-18·SC-19)** 은 직접 확인한다.
실패 항목이 있으면 **E를 중단하고 원인 수정 후 재실행.**

### E-2. README + 증거 3종 (50분)

- 실행법(로컬 Docker 포함), 아키텍처 mermaid(ARCHITECTURE 1장·4-3·5-4 재사용), 기술 스택
- **증거 ①**: 팀 분할 **before/after 표**(스네이크만 vs hill-climbing, 표준편차·개선율 — A-3 벤치 산출물)
- **증거 ②**: 대진 자동 생성 GIF(스코어 입력 → 다음 경기 생성, **점수 정정 → 이후 재계산**)
- **증거 ③**: 팀 격리 통합 테스트 코드 스니펫 + "왜 403이 아니라 404인가"
- 보조 GIF: 실시간 투표 반영(SC-17), 오프라인→복구(SC-18)
- **"알려진 한계"(ARCHITECTURE 10장) 그대로 게재** — 최적해가 아니라는 점, MOM 익명성의 잔여 위험을 숨기지 않는다
- 쿼리 수 실측치(SC-21) 기재
- 트러블슈팅 섹션: 실제로 겪은 것만(없으면 억지로 쓰지 않는다)

### E-3. 배포 (25분 + 승인)

1. 프론트 Vercel — Root = 레포 루트, Build = `pnpm --filter @match-mate/shared build && pnpm --filter web build`, Output = `apps/web/dist`, `VITE_API_URL` 시크릿
2. **사람 게이트 ②**: 라이브 미리보기 + 리뷰 요약 제시 → OK 후 진행
3. 백엔드 Render(Docker) — **L 티어 쇼케이스이자 실사용 서비스라 라이브가 기본**
   - 시크릿: `DATABASE_URL`(pooled) / `DIRECT_URL`(direct) / `JWT_SECRET` / **`MOM_VOTE_SECRET`** / `CORS_ORIGINS`
   - 배포 후 `prisma migrate deploy` **1회** → `seed` **1회**
   - 무료 티어 스핀다운 → 콜드스타트 시 스냅샷 복구가 실제로 동작함을 README에 명시
4. 실사용 팀 온보딩: 실제 팀 계정을 **초대코드로 별도 생성**(데모 팀과 무관). 실팀 데이터는 데모 계정에서 절대 보이지 않음을 직접 확인

### E-4. 마감 (20분)

- Conventional Commits로 의미 단위 커밋 정리(`feat:` / `test:` / `docs:` / `chore:` / `refactor:`)
- `_portfolio-index/INDEX.md`에 05번 항목 추가, 커버리지 표 **데이터/알고리즘 0 → 1**
- `_portfolio-index/backlog.md` 갱신 — 다음 추천 유형을 **CRUD 또는 외부API 연동**(스택 다양성 관점에서 FastAPI/Spring)으로

---

## 덩어리 F — 소셜 로그인(F6) + 팀 채팅(F7) 백엔드 (implementer 1회 위임, 2026-08-04 추가)

**목표: OAuth 3종(구글·카카오·네이버) + 팀 채팅이 API 레벨에서 완결되고, 통합/단위 테스트로 검증됨.**

### F-1. 스키마 (30분)

- `schema.prisma`: `OAuthAccount`(DATA-MODEL 참고), `ChatMessage`, `RefreshToken.clientType` 복원, `User.passwordHash` nullable로 변경
- 마이그레이션 1개(이 전체 덩어리에서 스키마 변경은 이거 하나로 묶는다 — F6/F7이 각자 마이그레이션을 만들면 충돌 위험)

### F-2. OAuth 백엔드 (90분)

- `passport-google-oauth20` · `passport-kakao` · `passport-naver` 각 전략 등록. `.env`에 `GOOGLE_CLIENT_ID/SECRET`·`KAKAO_CLIENT_ID/SECRET`·`NAVER_CLIENT_ID/SECRET` 자리만 만든다(실제 키 없이도 로컬 개발·빌드가 깨지면 안 됨 — 키 미설정 시 해당 전략만 비활성화하고 나머지는 정상 동작)
- `GET /auth/oauth/:provider`, `GET /auth/oauth/:provider/callback` (API.md 3장 그대로)
- `state`는 `{ intent, inviteCode?, teamName? }`를 JWT로 서명(만료 5분)
- 콜백 로직은 기존 `AuthService.register()`의 초대코드/새팀 분기를 **재사용**한다(새로 안 짠다) — `passwordHash: null` + `OAuthAccount` 생성만 추가
- F6-5(이메일 충돌) 409 처리

### F-3. 팀 채팅 백엔드 (60분)

- `GET /teams/me/chat`(커서 페이지네이션), `POST /teams/me/chat`
- `MatchGateway`의 기존 `team:{teamId}` 자동 join 자리를 그대로 쓴다 — 새 게이트웨이 안 만든다
- 저장 커밋 후에만 `chat:message` emit(pingboard 원칙)

### F-4. 테스트 (45분)

- 단위: OAuth 콜백의 3가지 분기(신규-초대코드/신규-새팀/기존-로그인), 이메일 충돌 409
- 통합(Testcontainers): 다른 팀 채팅 조회 시 404(팀 격리), `OAuthAccount` unique 제약(같은 프로바이더 계정 중복 연동 방지)

### F 완료 조건

- [ ] `.env`에 실제 키를 안 넣은 상태에서도 `pnpm --filter api build`·기존 이메일/비밀번호 로그인 전부 정상
- [ ] `pnpm test` / `test:int` 통과
- [ ] Swagger `/docs`에 신규 엔드포인트 노출

---

## 덩어리 G — 소셜 로그인 + 채팅 프론트엔드 (implementer 1회 위임)

**F 완료 후 진행.**

- 로그인/회원가입 화면에 "Google로 계속하기" · "카카오로 계속하기" · "네이버로 계속하기" 버튼(회원가입 화면에서는 초대코드/새팀 입력값을 유지한 채 버튼 클릭 시 쿼리로 실어 보낸다)
- OAuth 콜백 리다이렉트를 받는 프론트 라우트(예: `/auth/callback`) — 토큰 수신 후 기존 로그인 성공 처리와 동일 경로 재사용
- 네비게이션에 "채팅" 탭 추가. 메시지 목록(무한스크롤 또는 "이전 메시지 더보기") + 입력창. `useTeamSocket` 훅을 새로 만들거나 `useMatchSocket`과 공유 가능한 부분은 추출(중복 최소화)
- 완료 조건: 실제 브라우저로 (키가 없으면) 이메일/비밀번호 로그인 정상 동작 확인 + 채팅 두 브라우저 컨텍스트로 실시간 확인

---

## 덩어리 H — Expo React Native 앱 (Phase 1.5) — **완료 2026-08-04**

**1차는 "핵심 화면만 먼저"로 시작(Part 1 백엔드→Part 2 앱), 완료 확인 직후 사용자가 "앱 완성부터" 이어가기로 확정 — 웹과 화면 패리티까지 마쳤다.**

- [x] Part 1 — `/auth/register`·`/login`·`/refresh`·`/logout`에 `X-Client-Type: mobile` 분기(바디로 refreshToken 왕복), OAuth 콜백의 `MOBILE_APP_SCHEME` 딥링크 분기, `RefreshToken.clientType` 실제 기록. 웹 경로 무회귀 확인(유닛 49/통합 22 테스트 + curl 직접 검증).
- [x] Part 2(핵심 화면) — 로그인·회원가입·대시보드(다가오는 매치)·매치 상세 board.
- [x] Part 3(완성) — 임시 zustand 라우팅을 `@react-navigation`(bottom-tabs+native-stack)으로 교체(6개 탭: 대시보드·매치·랭킹·채팅·건의함·팀관리+마이페이지 통합). 매치 목록(상태 필터)·랭킹(MOM+출석률)·팀 채팅(소켓 SC-19 재연결 공유)·건의함(ADMIN 상태변경)·팀관리(초대코드·정기일정·조끼·멤버 편집, ADMIN 게이팅) 추가, 대시보드에 개인 통계 카드까지 붙여 웹과 패리티 완성.
- 검증: `expo start --web`+Playwright로 6개 탭 전부 실데이터 렌더 + 매치상세 push/back 네비게이션 확인. **추가로 안드로이드 에뮬레이터(Pixel_7 AVD)를 headless로 실제 부팅해 Expo Go로 온디바이스 검증까지 완료**(로그인→대시보드→매치상세 소켓연결) — 1차 라운드의 "실기기 미검증" 한계를 해소함.

---

## 덩어리 I — 회비 장부(F8) + 출석 현황표 (웹 우선) — **완료 2026-08-04**

**팀이 실제 쓰던 구글시트(회비=선수×월, 출석=선수×날짜) 대체가 목표. 팀에 바로 보여줄 예정이라 웹만 먼저 — 모바일은 다음 라운드.** 구현 전 실제 데이터 기반 시안을 먼저 만들어 사용자 확인을 받은 뒤 진행. 완료 후 팀관리 페이지가 카드 5개가 한 화면에 쌓여 스크롤이 너무 길어진다는 피드백을 받아 "팀 설정/멤버 관리/회비 관리" 3개 서브탭으로 재구성.

- 백엔드: `DuesPayment` 모델 + `Team.monthlyDuesAmount` + `User.duesOverrideAmount` 마이그레이션, `GET/PUT /teams/me/dues`, `GET /rankings/attendance-grid`(새 스키마 없음, `AttendanceCheck` 집계) — API.md 예시 그대로
- 웹: 팀관리 페이지에 "회비" 섹션(연도 그리드, ADMIN 토글) 추가, 랭킹 페이지에 "랭킹 ↔ 출석표" 뷰 토글 추가
- 완료 조건: 팀 실제 구글시트와 나란히 놓고 비교했을 때 같은 정보를 보여주는지(선수별 월별 납부 O/X, 선수별 날짜별 출석 O/X + 합계) 실제 데이터로 확인
- 다음 라운드: 모바일(RN) 패리티

---

## 리스크와 컷 라인

시간이 부족하면 **이 순서로 잘라낸다**(위에서부터 먼저 버림).

1. 랭킹 페이지의 Recharts 차트 → 숫자 표만
2. `PATCH /team-split/swap`(수동 스왑) → 자동 분할 + "다시 나누기"만
3. 피드백 게시판 → 목록·작성만(상태 변경 제외)
4. 대시보드의 개인 통계 카드 → 다가오는 매치 카드만
5. 통합 테스트 6개 중 `board-query-count` → 개발 로그 실측 캡처로 대체

**절대 자르지 않는 것**

- 밸런스 분할 알고리즘 + 그 유닛테스트(SC-1~SC-6)와 **개선율 수치**
- 대진 로테이션 엔진 + 정정 재계산 멱등성(SC-7~SC-9)
- 팀 격리 404(SC-10) · MOM 비식별 + 1인1표(SC-11·12) · 개봉 멱등(SC-13)
- 재연결 스냅샷 복구(SC-18) · 소켓 룸 인가(SC-16)
- 데모 계정 규약(SC-15)

이 5개가 없으면 MATCH MATE는 "출석 체크 CRUD 앱"이 되고, 데이터/알고리즘 유형 커버리지도 채워지지 않는다.
