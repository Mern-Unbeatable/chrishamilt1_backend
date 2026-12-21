-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN "kycStatus" "KycStatus" NOT NULL DEFAULT 'NOT_REQUIRED';
ALTER TABLE "users" ADD COLUMN "sumsubApplicantId" TEXT;
ALTER TABLE "users" ADD COLUMN "kycReviewedAt" TIMESTAMP(3);

-- Existing tradesmen stay usable; new registrations start as PENDING
UPDATE "users" SET "kycStatus" = 'APPROVED' WHERE "role" = 'TRADESMAN';

-- CreateIndex
CREATE INDEX "users_kycStatus_idx" ON "users"("kycStatus");
CREATE INDEX "users_sumsubApplicantId_idx" ON "users"("sumsubApplicantId");
