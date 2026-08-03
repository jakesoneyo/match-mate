-- AlterEnum
BEGIN;
CREATE TYPE "CheckinSource_new" AS ENUM ('SELF', 'ADMIN');
ALTER TABLE "public"."attendance_checks" ALTER COLUMN "source" DROP DEFAULT;
ALTER TABLE "attendance_checks" ALTER COLUMN "source" TYPE "CheckinSource_new" USING ("source"::text::"CheckinSource_new");
ALTER TYPE "CheckinSource" RENAME TO "CheckinSource_old";
ALTER TYPE "CheckinSource_new" RENAME TO "CheckinSource";
DROP TYPE "public"."CheckinSource_old";
ALTER TABLE "attendance_checks" ALTER COLUMN "source" SET DEFAULT 'SELF';
COMMIT;

-- AlterTable
ALTER TABLE "matches" DROP COLUMN "venueLat",
DROP COLUMN "venueLng",
DROP COLUMN "venueRadiusM";

-- AlterTable
ALTER TABLE "refresh_tokens" DROP COLUMN "clientType";
