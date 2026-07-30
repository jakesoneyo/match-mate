-- 수기 SQL: Prisma 스키마 문법으로 표현할 수 없는 제약(DATA-MODEL 5-1)
-- 컬럼명은 schema.prisma에 @map을 쓰지 않아 Prisma 기본값(camelCase)을 그대로 쓴다.

-- ① MOM 개봉 스케줄러(매 1분) 전용 부분 인덱스.
--    momStatus='OPEN'인 행은 항상 팀 수 수준으로 적어 부분 인덱스가 유리하다(DATA-MODEL 4-1).
CREATE INDEX "matches_mom_open_idx" ON "matches" ("endedAt") WHERE "momStatus" = 'OPEN';

-- ② 배정 행은 유저 배정이거나 게스트 배정이거나 — 둘 중 정확히 하나만 허용한다.
ALTER TABLE "team_assignments"
  ADD CONSTRAINT "team_assignments_user_xor_guest"
  CHECK (("userId" IS NULL) <> ("guestId" IS NULL));

-- ③ 용병 인원 상한(0~3) — 앱 검증(Zod)과 이중화.
ALTER TABLE "attendance_votes"
  ADD CONSTRAINT "attendance_votes_guest_count_range"
  CHECK ("guestCount" BETWEEN 0 AND 3);
