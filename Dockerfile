# MATCH MATE API — 멀티스테이지 빌드(PLAN C-6). 프론트(apps/web)는 Vercel에 별도 배포되므로
# 이 이미지는 packages/shared + apps/api만 포함한다.
# 마이그레이션은 컨테이너 기동 시 실행하지 않는다 — 배포 플랫폼의 별도 릴리스 커맨드
# (`pnpm --filter api prisma:deploy`)로 실행해 롤백 가능한 상태를 유지한다(DATA-MODEL 5-1).

# ── build: 워크스페이스 설치 + shared·api 빌드 + prod 전용 산출물 추출 ──
FROM node:22-alpine AS build
WORKDIR /repo

RUN corepack enable && corepack prepare pnpm@9 --activate

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/api/package.json apps/api/package.json

# api와 그 워크스페이스 의존성(shared)만 설치한다 — apps/web은 아직 없거나 무관하다
RUN pnpm install --frozen-lockfile --filter api...

COPY packages/shared packages/shared
COPY apps/api apps/api

# 빌드 단계 전용 더미값 — `prisma generate`가 prisma.config.ts를 로드할 때 DIRECT_URL이
# "존재하는지"만 확인하고 실제로 연결하지는 않는다. 배포 플랫폼의 런타임 환경변수(진짜 시크릿)가
# 컨테이너 기동 시 이 값을 덮어쓰므로 여기 값은 절대 실제로 쓰이지 않는다.
ENV DIRECT_URL="postgresql://build:build@localhost:5432/build"

RUN pnpm --filter @match-mate/shared build
RUN pnpm --filter api build

# pnpm deploy: api 패키지 + prod 의존성만 담은 독립 실행 폴더를 만든다(런타임 이미지 최소화)
RUN pnpm deploy --filter api --prod /prod/api

# ── runtime: 최소 이미지. 소스·devDependencies·워크스페이스 심링크가 전혀 없다 ──
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN corepack enable && corepack prepare pnpm@9 --activate

COPY --from=build /prod/api ./

EXPOSE 3000
CMD ["node", "dist/src/main.js"]
