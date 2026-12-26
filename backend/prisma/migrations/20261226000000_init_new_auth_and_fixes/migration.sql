-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_daayitwa" AS ENUM ('student', 'guzrahuastudent', 'admin');

-- CreateEnum
CREATE TYPE "verify" AS ENUM ('unverified', 'pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "available_yesorno" AS ENUM ('open', 'busy', 'gone');

-- CreateEnum
CREATE TYPE "requesttype" AS ENUM ('Resume Reviews', 'Placement Preparation', 'Higher Studies', 'Startups & Entrepreneurship', 'Open for Hiring', 'Domain / Career Switch');

-- CreateEnum
CREATE TYPE "requeststatus" AS ENUM ('pending', 'accepted', 'declined', 'expired', 'blocked');

-- CreateEnum
CREATE TYPE "reportkahaal" AS ENUM ('open', 'reviewd', 'resolved', 'dismissed');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rollNo" TEXT,
    "batch" INTEGER,
    "branch" TEXT,
    "collegeEmail" TEXT,
    "personalEmail" TEXT,
    "backupEmailVerified" BOOLEAN NOT NULL DEFAULT false,
    "phone" TEXT,
    "passwordHash" TEXT,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "linkedinId" TEXT,
    "role" "user_daayitwa" NOT NULL DEFAULT 'student',
    "verificationStatus" "verify" NOT NULL DEFAULT 'unverified',
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recordimp" (
    "id" TEXT NOT NULL,
    "rollNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "batch" INTEGER NOT NULL,
    "branch" TEXT NOT NULL,
    "cmail" TEXT,
    "cphone" TEXT,
    "multipleid" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recordimp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_onboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dockey" TEXT NOT NULL,
    "linkedinurl" TEXT,
    "claimedRollNo" TEXT,
    "submissionType" TEXT NOT NULL DEFAULT 'alumni_signup',
    "aijson" JSONB,
    "status" "verify" NOT NULL DEFAULT 'pending',
    "rejectionReason" TEXT,
    "reviewd" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "submission_onboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_profile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "company" TEXT,
    "role" TEXT,
    "city" TEXT,
    "higherStudies" TEXT,
    "linkedinUrl" TEXT,
    "openToReferrals" BOOLEAN NOT NULL DEFAULT false,
    "availability" "available_yesorno" NOT NULL DEFAULT 'open',
    "helpTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "monthlyCap" INTEGER NOT NULL DEFAULT 5,
    "monthlyAcceptedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alumni_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request" (
    "id" TEXT NOT NULL,
    "fromStudentId" TEXT NOT NULL,
    "toAlumnusId" TEXT NOT NULL,
    "type" "requesttype" NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "status" "requeststatus" NOT NULL DEFAULT 'pending',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "block" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "block_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_hist" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_hist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reportedUserId" TEXT NOT NULL,
    "requestId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "reportkahaal" NOT NULL DEFAULT 'open',
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "metadataJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_rollNo_key" ON "user"("rollNo");

-- CreateIndex
CREATE UNIQUE INDEX "user_collegeEmail_key" ON "user"("collegeEmail");

-- CreateIndex
CREATE UNIQUE INDEX "user_personalEmail_key" ON "user"("personalEmail");

-- CreateIndex
CREATE UNIQUE INDEX "user_phone_key" ON "user"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "user_linkedinId_key" ON "user"("linkedinId");

-- CreateIndex
CREATE INDEX "user_batch_idx" ON "user"("batch");

-- CreateIndex
CREATE INDEX "user_role_verificationStatus_idx" ON "user"("role", "verificationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "recordimp_rollNo_key" ON "recordimp"("rollNo");

-- CreateIndex
CREATE INDEX "recordimp_batch_idx" ON "recordimp"("batch");

-- CreateIndex
CREATE INDEX "recordimp_multipleid_idx" ON "recordimp"("multipleid");

-- CreateIndex
CREATE INDEX "submission_onboard_userId_idx" ON "submission_onboard"("userId");

-- CreateIndex
CREATE INDEX "submission_onboard_status_idx" ON "submission_onboard"("status");

-- CreateIndex
CREATE INDEX "submission_onboard_claimedRollNo_idx" ON "submission_onboard"("claimedRollNo");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_profile_userId_key" ON "alumni_profile"("userId");

-- CreateIndex
CREATE INDEX "alumni_profile_company_idx" ON "alumni_profile"("company");

-- CreateIndex
CREATE INDEX "alumni_profile_city_idx" ON "alumni_profile"("city");

-- CreateIndex
CREATE INDEX "alumni_profile_openToReferrals_availability_idx" ON "alumni_profile"("openToReferrals", "availability");

-- CreateIndex
CREATE INDEX "request_fromStudentId_toAlumnusId_status_idx" ON "request"("fromStudentId", "toAlumnusId", "status");

-- CreateIndex
CREATE INDEX "request_fromStudentId_toAlumnusId_status_respondedAt_idx" ON "request"("fromStudentId", "toAlumnusId", "status", "respondedAt");

-- CreateIndex
CREATE INDEX "request_fromStudentId_toAlumnusId_status_expiresAt_idx" ON "request"("fromStudentId", "toAlumnusId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "request_toAlumnusId_status_idx" ON "request"("toAlumnusId", "status");

-- CreateIndex
CREATE INDEX "request_status_expiresAt_idx" ON "request"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "block_blockedId_idx" ON "block"("blockedId");

-- CreateIndex
CREATE UNIQUE INDEX "block_blockerId_blockedId_key" ON "block"("blockerId", "blockedId");

-- CreateIndex
CREATE INDEX "message_hist_requestId_createdAt_idx" ON "message_hist"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "report_status_idx" ON "report"("status");

-- CreateIndex
CREATE INDEX "report_reportedUserId_idx" ON "report"("reportedUserId");

-- CreateIndex
CREATE INDEX "activity_userId_eventType_idx" ON "activity"("userId", "eventType");

-- CreateIndex
CREATE INDEX "activity_createdAt_idx" ON "activity"("createdAt");

-- AddForeignKey
ALTER TABLE "submission_onboard" ADD CONSTRAINT "submission_onboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_onboard" ADD CONSTRAINT "submission_onboard_reviewd_fkey" FOREIGN KEY ("reviewd") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_profile" ADD CONSTRAINT "alumni_profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_fromStudentId_fkey" FOREIGN KEY ("fromStudentId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_toAlumnusId_fkey" FOREIGN KEY ("toAlumnusId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "block" ADD CONSTRAINT "block_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "block" ADD CONSTRAINT "block_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hist" ADD CONSTRAINT "message_hist_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hist" ADD CONSTRAINT "message_hist_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "request"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity" ADD CONSTRAINT "activity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enforce at most one active (pending or accepted) request per student-alumnus pair
CREATE UNIQUE INDEX "request_one_active_pair_idx"
ON "request" ("fromStudentId", "toAlumnusId")
WHERE "status" IN ('pending', 'accepted');
