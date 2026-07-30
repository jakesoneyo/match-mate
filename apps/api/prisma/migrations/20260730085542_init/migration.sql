-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "Rating" AS ENUM ('S', 'A', 'B', 'C');

-- CreateEnum
CREATE TYPE "Position" AS ENUM ('PIVO', 'ALA', 'FIXO', 'GOLEIRO');

-- CreateEnum
CREATE TYPE "VoteStatus" AS ENUM ('GOING', 'NOT_GOING', 'UNDECIDED');

-- CreateEnum
CREATE TYPE "CheckinSource" AS ENUM ('SELF', 'ADMIN', 'GEOFENCE');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('SCHEDULED', 'LIVE', 'FINISHED', 'CANCELED');

-- CreateEnum
CREATE TYPE "MomStatus" AS ENUM ('NOT_OPEN', 'OPEN', 'REVEALED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "Squad" AS ENUM ('A', 'B', 'C');

-- CreateEnum
CREATE TYPE "GameWinner" AS ENUM ('A', 'B', 'C', 'DRAW');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'DONE');

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "inviteCode" VARCHAR(12) NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "regularWeekday" SMALLINT,
    "regularTime" VARCHAR(5),
    "regularVenueName" VARCHAR(60),
    "regularVenueAddr" VARCHAR(160),
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Seoul',
    "lateGraceMinutes" INTEGER NOT NULL DEFAULT 5,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "squad_jerseys" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "squad" "Squad" NOT NULL,
    "label" VARCHAR(20) NOT NULL,
    "colorHex" VARCHAR(7) NOT NULL,

    CONSTRAINT "squad_jerseys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(60) NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'MEMBER',
    "rating" "Rating" NOT NULL DEFAULT 'B',
    "position" "Position" NOT NULL DEFAULT 'ALA',
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "familyId" UUID NOT NULL,
    "replacedById" UUID,
    "clientType" VARCHAR(10) NOT NULL DEFAULT 'web',
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "kickoffAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'SCHEDULED',
    "venueName" VARCHAR(60),
    "venueAddress" VARCHAR(160),
    "venueLat" DECIMAL(10,7),
    "venueLng" DECIMAL(10,7),
    "venueRadiusM" INTEGER,
    "teamsVersion" INTEGER NOT NULL DEFAULT 0,
    "splitSeed" BIGINT,
    "squadCount" INTEGER,
    "bracketSeed" BIGINT,
    "momStatus" "MomStatus" NOT NULL DEFAULT 'NOT_OPEN',
    "momRevealedAt" TIMESTAMPTZ(3),
    "endedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_votes" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "VoteStatus" NOT NULL,
    "guestCount" SMALLINT NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attendance_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_checks" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "checkedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isLate" BOOLEAN NOT NULL DEFAULT false,
    "source" "CheckinSource" NOT NULL DEFAULT 'SELF',
    "checkedById" UUID,

    CONSTRAINT "attendance_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_guests" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "invitedById" UUID NOT NULL,
    "name" VARCHAR(30) NOT NULL DEFAULT '게스트',
    "rating" "Rating" NOT NULL DEFAULT 'B',
    "position" "Position" NOT NULL DEFAULT 'ALA',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_assignments" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "userId" UUID,
    "guestId" UUID,
    "squad" "Squad" NOT NULL,
    "jerseyColorHex" VARCHAR(7) NOT NULL,
    "powerSnapshot" DECIMAL(6,2) NOT NULL,

    CONSTRAINT "team_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bracket_games" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "gameNo" INTEGER NOT NULL,
    "squadHome" "Squad" NOT NULL,
    "squadAway" "Squad" NOT NULL,
    "homeScore" INTEGER,
    "awayScore" INTEGER,
    "winnerSquad" "GameWinner",
    "playedAt" TIMESTAMPTZ(3),

    CONSTRAINT "bracket_games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mom_votes" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "voterHash" CHAR(64) NOT NULL,
    "targetId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mom_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mom_awards" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "voteCount" INTEGER NOT NULL,
    "awardedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mom_awards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_posts" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "content" TEXT NOT NULL,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feedback_posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "teams_inviteCode_key" ON "teams"("inviteCode");

-- CreateIndex
CREATE UNIQUE INDEX "squad_jerseys_teamId_squad_key" ON "squad_jerseys"("teamId", "squad");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_teamId_role_idx" ON "users"("teamId", "role");

-- CreateIndex
CREATE INDEX "users_teamId_position_idx" ON "users"("teamId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_userId_revokedAt_idx" ON "refresh_tokens"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "refresh_tokens_familyId_idx" ON "refresh_tokens"("familyId");

-- CreateIndex
CREATE INDEX "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");

-- CreateIndex
CREATE INDEX "matches_teamId_kickoffAt_idx" ON "matches"("teamId", "kickoffAt" DESC);

-- CreateIndex
CREATE INDEX "matches_momStatus_endedAt_idx" ON "matches"("momStatus", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "matches_teamId_kickoffAt_key" ON "matches"("teamId", "kickoffAt");

-- CreateIndex
CREATE INDEX "attendance_votes_matchId_status_idx" ON "attendance_votes"("matchId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_votes_matchId_userId_key" ON "attendance_votes"("matchId", "userId");

-- CreateIndex
CREATE INDEX "attendance_checks_userId_matchId_idx" ON "attendance_checks"("userId", "matchId");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_checks_matchId_userId_key" ON "attendance_checks"("matchId", "userId");

-- CreateIndex
CREATE INDEX "match_guests_matchId_idx" ON "match_guests"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "team_assignments_guestId_key" ON "team_assignments"("guestId");

-- CreateIndex
CREATE INDEX "team_assignments_matchId_squad_idx" ON "team_assignments"("matchId", "squad");

-- CreateIndex
CREATE INDEX "team_assignments_userId_matchId_idx" ON "team_assignments"("userId", "matchId");

-- CreateIndex
CREATE UNIQUE INDEX "team_assignments_matchId_userId_key" ON "team_assignments"("matchId", "userId");

-- CreateIndex
CREATE INDEX "bracket_games_matchId_idx" ON "bracket_games"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "bracket_games_matchId_gameNo_key" ON "bracket_games"("matchId", "gameNo");

-- CreateIndex
CREATE INDEX "mom_votes_matchId_targetId_idx" ON "mom_votes"("matchId", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "mom_votes_matchId_voterHash_key" ON "mom_votes"("matchId", "voterHash");

-- CreateIndex
CREATE INDEX "mom_awards_teamId_awardedAt_idx" ON "mom_awards"("teamId", "awardedAt" DESC);

-- CreateIndex
CREATE INDEX "mom_awards_userId_idx" ON "mom_awards"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "mom_awards_matchId_userId_key" ON "mom_awards"("matchId", "userId");

-- CreateIndex
CREATE INDEX "feedback_posts_teamId_status_createdAt_idx" ON "feedback_posts"("teamId", "status", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "squad_jerseys" ADD CONSTRAINT "squad_jerseys_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_votes" ADD CONSTRAINT "attendance_votes_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_votes" ADD CONSTRAINT "attendance_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_checks" ADD CONSTRAINT "attendance_checks_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_checks" ADD CONSTRAINT "attendance_checks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_checks" ADD CONSTRAINT "attendance_checks_checkedById_fkey" FOREIGN KEY ("checkedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_guests" ADD CONSTRAINT "match_guests_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_guests" ADD CONSTRAINT "match_guests_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_assignments" ADD CONSTRAINT "team_assignments_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_assignments" ADD CONSTRAINT "team_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_assignments" ADD CONSTRAINT "team_assignments_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "match_guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bracket_games" ADD CONSTRAINT "bracket_games_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mom_votes" ADD CONSTRAINT "mom_votes_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mom_votes" ADD CONSTRAINT "mom_votes_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mom_awards" ADD CONSTRAINT "mom_awards_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mom_awards" ADD CONSTRAINT "mom_awards_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mom_awards" ADD CONSTRAINT "mom_awards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_posts" ADD CONSTRAINT "feedback_posts_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_posts" ADD CONSTRAINT "feedback_posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
