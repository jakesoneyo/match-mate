-- CreateTable
CREATE TABLE "game_goals" (
    "id" UUID NOT NULL,
    "gameId" UUID NOT NULL,
    "squad" "Squad" NOT NULL,
    "scorerUserId" UUID,
    "scorerGuestId" UUID,
    "assistUserId" UUID,
    "assistGuestId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_goals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "game_goals_gameId_idx" ON "game_goals"("gameId");

-- CreateIndex
CREATE INDEX "game_goals_scorerUserId_idx" ON "game_goals"("scorerUserId");

-- AddForeignKey
ALTER TABLE "game_goals" ADD CONSTRAINT "game_goals_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "bracket_games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_goals" ADD CONSTRAINT "game_goals_scorerUserId_fkey" FOREIGN KEY ("scorerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_goals" ADD CONSTRAINT "game_goals_scorerGuestId_fkey" FOREIGN KEY ("scorerGuestId") REFERENCES "match_guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_goals" ADD CONSTRAINT "game_goals_assistUserId_fkey" FOREIGN KEY ("assistUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_goals" ADD CONSTRAINT "game_goals_assistGuestId_fkey" FOREIGN KEY ("assistGuestId") REFERENCES "match_guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수기 SQL: Prisma 스키마 문법으로 표현할 수 없는 제약(DATA-MODEL 5-1 컨벤션, 20260730090000 참고).

-- ① 득점자는 회원이거나 게스트이거나 — 둘 중 정확히 하나만 허용한다(team_assignments의
--    user_xor_guest와 동일한 문구).
ALTER TABLE "game_goals"
  ADD CONSTRAINT "game_goals_scorer_user_xor_guest"
  CHECK (("scorerUserId" IS NULL) <> ("scorerGuestId" IS NULL));

-- ② 도움은 선택이라 위 XOR과 다르다 — 둘 다 NULL(무도움)은 허용하고, 둘 다 채워지는
--    경우만 금지한다.
ALTER TABLE "game_goals"
  ADD CONSTRAINT "game_goals_assist_at_most_one"
  CHECK (NOT ("assistUserId" IS NOT NULL AND "assistGuestId" IS NOT NULL));
