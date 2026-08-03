# MATCH MATE

매주 반복되는 풋살 모임 운영(참석 취합 → 팀 나누기 → 대진 짜기 → MOM 투표)을 한 앱으로 대체하는 실사용 서비스.
포트폴리오 관점에서는 **밸런스 팀 자동 분할**과 **3팀 로테이션 대진 생성**, 두 개의 순수 알고리즘이 이 프로젝트의 본체다.

- **데모 로그인**: 로그인 화면의 "회원가입 없이 둘러보기" 버튼 → `admin`/`admin` 원클릭 (bcrypt 정상 비교를 통과하는 진짜 계정, 우회 엔드포인트 없음)
- **라이브**: 프론트 [match-mate-wine.vercel.app](https://match-mate-wine.vercel.app) / 백엔드 [match-mate-api-as81.onrender.com](https://match-mate-api-as81.onrender.com)(Render 무료 티어라 비활성 시 스핀다운 — 첫 요청은 콜드스타트로 최대 50초 걸릴 수 있음)

---

## 1. 기술 스택

| 영역        | 선택                                                                          |
| ----------- | ----------------------------------------------------------------------------- |
| 백엔드      | NestJS · TypeScript · Prisma 7(`prisma-client` 생성기) + `@prisma/adapter-pg` |
| 인증        | Passport-JWT · access(메모리, 15분) + refresh(httpOnly 쿠키, 회전+재사용탐지) |
| 검증        | Zod(`packages/shared`에서 프론트·백엔드·소켓 페이로드 공용)                   |
| 실시간      | Socket.IO(`match:{matchId}` 룸)                                               |
| DB          | Neon Postgres                                                                 |
| API 문서    | `@nestjs/swagger` (`/docs`)                                                   |
| 테스트      | Jest + supertest(단위) · Jest + **Testcontainers**(통합, 진짜 Postgres)       |
| 프론트      | React + Vite + TypeScript + Tailwind v4                                       |
| 상태 관리   | Zustand(인증) + TanStack Query(서버 상태, board 캐시가 유일한 진실)           |
| 차트/아이콘 | Recharts · lucide-react                                                       |
| CI/배포     | GitHub Actions · Docker(멀티스테이지) · Vercel(프론트) · Render(백엔드)       |

---

## 2. 아키텍처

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

**핵심 배치 원칙**

1. **계산은 `packages/shared`, 부수효과는 `apps/api`.** `splitTeams()`·`generateSchedule()`은 DB도 소켓도 시간도 모르는 순수 함수 — 그래서 알고리즘이 DB 없이 단독 테스트된다.
2. **같은 Zod 스키마를 웹과 서버가 공유한다** — 프론트 폼 검증·서버 입력 검증·소켓 페이로드 타입을 한 벌로.
3. **DB가 유일한 진실, 소켓은 힌트 채널.** 재연결하면 `GET /matches/:id/board` 스냅샷으로 화면 전체를 다시 그린다.
4. **팀 격리는 쿼리 레벨에서.** 모든 팀 스코프 조회의 `where`에 `teamId`가 들어간다 — 앱 레이어 필터링에 의존하지 않는다.

전체 아키텍처(폴더 구조, 인증 흐름, WebSocket 룸 설계, Phase 2 확장 계획 등)는 [ARCHITECTURE.md](./ARCHITECTURE.md) 참고.

### 2-1. 밸런스 팀 자동 분할 — `splitTeams`

```mermaid
flowchart TD
    A["입력: 선수 배열(power·position 포함)<br/>opts: teamCount·seed"] --> B["① decideTeamCount<br/>10~14 → 2팀 / 15~18 → 3팀"]
    B --> C["② GK 선배정<br/>GOLEIRO를 전력순으로 팀에 1명씩 라운드로빈"]
    C --> D["③ 나머지를 전력 내림차순 정렬<br/>(동점은 seed PRNG로 셔플 → 재추첨 지원)"]
    D --> E["④ 스네이크 드래프트<br/>1→2→3→3→2→1 배정 · O(n log n)"]
    E --> F["⑤ hill-climbing<br/>모든 1:1 스왑 후보(≤153개) 평가"]
    F --> G{"최선 스왑이<br/>cost를 낮추는가?"}
    G -- 예 --> H["적용 후 반복"]
    H --> I{"cost ≤ 임계값<br/>또는 200회 초과?"}
    I -- 아니오 --> F
    I -- 예 --> J
    G -- 아니오 --> J["⑥ 결과 반환<br/>{ squads, powerStd, cost, iterations, converged }"]

    style E fill:#fde68a,stroke:#b45309
    style F fill:#fde68a,stroke:#b45309
```

**왜 최적해를 구하지 않는가**: 다방향 수 분할(multiway number partitioning)은 NP-hard이고, 포지션 분산·GK 하드 제약까지 붙으면 목적함수가 다중이 된다. 반면 현장 요구는 "완벽한 균형"이 아니라 "몰빵이 아닐 것" — 표준편차 2점(레이팅 반 등급 이하) 정도면 사람은 차이를 못 느낀다. 그래서 최적성 대신 **속도·결정론·설명 가능성**을 택했고, 그 판단을 주장이 아니라 수치로 증명한다(증거① 참고).

### 2-2. 재연결 안전성(SC-18) — pingboard 프로젝트에서 검증된 패턴 재사용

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

스냅샷 엔드포인트가 하나(`/matches/:id/board`)라서 복구 경로도 하나다 — 이벤트별 복구 로직을 따로 만들지 않는다.

---

## 3. 증거 (주장이 아니라 수치·코드로)

### 증거① — 팀 분할: 스네이크 드래프트만 vs + hill-climbing (100케이스 평균)

```
스네이크 드래프트만(baseline) 평균 표준편차: 2.649
+ hill-climbing 후 평균 표준편차:            0.885
평균 비용(cost) 개선율:                       27.75%
```

(`packages/shared/test/split.spec.ts`, 시드 고정 100케이스 프로퍼티 테스트 — `pnpm --filter @match-mate/shared test`로 재현 가능)

### 증거② — 대진 자동 생성 + 정정 재계산 (F3-6)

![대진 자동 생성 및 정정 재계산](./docs/evidence/bracket-correction.gif)

3팀 로테이션에서 1경기(A 3:1 B) → 2경기(B 2:1 C) 입력 후, **1경기 점수를 뒤집어 정정**(A 1:3 B)하면:

- 2경기는 이제 원래 조합(B vs C)이 새 프로젝션(A vs C)과 어긋나 **"재확인 필요" 배지**가 뜨고, 스코어는 삭제되지 않고 보존된다.
- 3경기는 아직 스코어가 없었으므로 새 프로젝션(B vs C)으로 조용히 교체된다.

서버가 실제 코트에서 뛴 조합과 기록된 스코어의 정합성을 임의로 재배정하지 않는다는 원칙(F3-6)이 그대로 지켜진다.

### 증거③ — 팀 격리: 다른 팀 리소스는 403이 아니라 404(SC-10)

```ts
// apps/api/test/integration/team-isolation.int-spec.ts (발췌)
it("팀 A 토큰으로 팀 B의 매치 id를 조회하면 404", async () => {
  await request(app.getHttpServer())
    .get(`/matches/${teamBMatchId}/board`)
    .set("Authorization", `Bearer ${teamAToken}`)
    .expect(404);
});
```

**왜 403이 아니라 404인가**: 403은 "그 리소스는 존재하지만 권한이 없다"는 뜻이라 존재 여부 자체가 샌다. 팀 스코프 데이터는 다른 팀에게 **존재조차 알려주지 않아야** 해서, 모든 팀 스코프 조회는 `findFirst({ where: { id, teamId } })` 형태로 짜여 있다 — "없음"과 "권한 없음"이 코드 레벨에서 같은 결과(404)로 수렴한다.

### SC-21 — 매치 상세 쿼리 수 실측 (N+1 없음)

```
SC-21 실측: 6명 쿼리 수=10, 18명 쿼리 수=10
```

(`apps/api/test/integration/board-query-count.int-spec.ts`, Prisma `$on('query')` 이벤트로 실제 DB 왕복 횟수를 셈 — 인원 수와 무관하게 고정됨을 실측으로 확인)

### 실시간 반영(SC-17) / 재연결 복구(SC-18)

![실시간 투표 반영](./docs/evidence/realtime-vote-sync.gif)

브라우저 2개(왼쪽 A, 오른쪽 B)에서 A가 투표를 변경하면 B의 화면이 새로고침 없이 즉시 갱신된다. 자동화 스크립트로 실측한 결과:

- SC-17(실시간 반영): B의 카운트가 **0ms**(다음 폴링 틱) 안에 갱신
- SC-18(오프라인 복구): B를 오프라인으로 돌린 사이 A가 투표를 변경 → B 온라인 복구 후 **6ms** 안에 정확히 동기화(재연결 시 board 스냅샷 재조회)
- SC-19(소켓 인증 실패): 잘못된 토큰으로 연결 시도 시 `connect_error`가 **정확히 1회**만 발생하고 무한 재시도 없음(`socket.active === false`를 소켓 미들웨어 인증 거부의 신호로 사용)

---

## 4. 실행법

### 로컬 개발

```bash
pnpm install
pnpm --filter @match-mate/shared build

# apps/api/.env, apps/web/.env를 .env.example 참고해 채운다(Neon Postgres 연결 문자열 필요)
pnpm --filter api run seed        # 데모 계정 + 완성된 지난 매치 시드(멱등)
pnpm dev:api                      # http://localhost:3000
pnpm dev:web                      # http://localhost:5173
```

### Docker (백엔드만 — 프론트는 Vercel 정적 배포)

```bash
docker build -t match-mate-api .
docker run -p 3000:3000 --env-file apps/api/.env match-mate-api
# 최초 1회: prisma migrate deploy + seed는 컨테이너 밖에서 별도 실행(마이그레이션을 기동 시 자동 실행하지 않는다)
```

### 검증

```bash
pnpm typecheck && pnpm lint && pnpm test          # 단위 테스트(shared 71개 + api 40개)
pnpm --filter api run test:int                    # 통합 테스트(Testcontainers, 6스위트 12개) — Docker 필요
pnpm build                                        # 전체 빌드
```

---

## 5. 알려진 한계

1. **단일 인스턴스 전용** — 수평 확장 시 소켓 브로드캐스트가 인스턴스를 넘지 못한다. Redis 어댑터 필요.
2. **팀 분할은 최적해가 아니다** — 임계값 기반 휴리스틱. 극단적 인원 구성(예: S 등급 1명 + C 등급 17명)에서는 표준편차 목표를 못 맞출 수 있고, 그때는 `converged: false`와 실제 지표를 화면에 그대로 노출한다(숨기지 않는다).
3. **MOM 익명성의 잔여 위험** — DB와 서버 환경변수를 동시에 가진 사람은 해시를 재계산할 수 있다(키 있는 해시의 본질적 한계). 그래서 개별 투표 행을 어떤 API로도 노출하지 않고, 총 투표 5건 미만이면 분포를 감춘다.
4. **레이팅은 사람이 매긴다** — 알고리즘은 입력의 품질을 넘어설 수 없다. 자동 레이팅(경기 결과 기반 Elo)은 다음 단계 후보.
5. **용병(게스트) 데이터의 한계** — 계정이 없어 승률·출석률 이력이 없다. 기본 등급 B로 시작, MOM 투표 대상에서도 제외.
6. **JWT의 `teamId`/`role` 지연** — 권한 변경이 최대 15분간 반영되지 않는다(access 토큰 수명).
7. **대진 로테이션은 매치가 열려 있는 동안만** — `FINISHED`/`CANCELED`로 닫힌 매치는 과거 점수를 정정해도 새 경기를 만들지 않는다. "몇 경기까지 할지"는 관리자가 매치 상태로 결정한다는 전제다.

---

## 6. 트러블슈팅 (실제로 겪은 것)

- **매치 종료 후에도 대진이 계속 생성되던 버그**: `BracketService.submitResult`가 새 프런티어 경기를 만들지 여부를 매치 상태와 무관하게 결정했다. 이미 `FINISHED`로 닫힌 매치를 정정 테스트하다가 발견 — 매치 `status`가 `SCHEDULED`/`LIVE`일 때만 새 경기를 생성하도록 수정.
- **통합 테스트가 실제 운영 DB에 몰래 접속하던 문제**: `ConfigModule.forRoot()`가 `AppModule`의 *static import 시점*에 `DATABASE_URL`을 이미 읽어버려서, 테스트의 `beforeAll`에서 환경변수를 바꿔도 반영되지 않았다. `overrideProvider(PrismaService)`로 테스트 컨테이너의 Prisma 인스턴스를 직접 주입하는 방식으로 해결.
- **MOM 득표 분포가 수상자 표만 보여주던 버그**: 개봉 결과를 `MomAward`(수상자 확정 테이블)에서만 읽고 있었다 — 전체 득표 분포를 보여주려면 `MomVote`를 target별로 재집계해야 했다.
- **Prisma 7의 WASM 쿼리 컴파일러 vs Jest**: 동적 `import()`를 쓰는데 Jest가 기본 설정으로는 이를 거부한다 — 통합테스트 스크립트에만 `NODE_OPTIONS=--experimental-vm-modules`를 추가.
- **`prisma`/`dotenv`가 devDependencies였던 문제**: 런타임(release-command 마이그레이션, `main.ts`의 `dotenv/config`)에 실제로 필요한데 devDep로 있어서 프로덕션 이미지에서 빠질 뻔했다 — `dependencies`로 이동.

---

## 7. 데모 계정

| 계정  | 비밀번호 | 비고                                                           |
| ----- | -------- | -------------------------------------------------------------- |
| admin | admin    | ADMIN 권한, `isDemo: true` 팀 소속(실제 팀 데이터와 완전 격리) |

로그인 화면의 **"회원가입 없이 둘러보기"** 버튼으로 원클릭 진입 가능. 데모 계정도 다른 계정과 동일하게 bcrypt 비밀번호 비교를 통과하며, 인증을 우회하는 별도 엔드포인트는 존재하지 않는다.
