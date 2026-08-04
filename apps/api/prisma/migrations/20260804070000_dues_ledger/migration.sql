-- AlterTable
ALTER TABLE "teams" ADD COLUMN     "monthlyDuesAmount" INTEGER NOT NULL DEFAULT 30000;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "duesOverrideAmount" INTEGER;

-- CreateTable
CREATE TABLE "dues_payments" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "yearMonth" VARCHAR(7) NOT NULL,
    "amount" INTEGER NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dues_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dues_payments_teamId_yearMonth_idx" ON "dues_payments"("teamId", "yearMonth");

-- CreateIndex
CREATE UNIQUE INDEX "dues_payments_teamId_userId_yearMonth_key" ON "dues_payments"("teamId", "userId", "yearMonth");

-- AddForeignKey
ALTER TABLE "dues_payments" ADD CONSTRAINT "dues_payments_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dues_payments" ADD CONSTRAINT "dues_payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
