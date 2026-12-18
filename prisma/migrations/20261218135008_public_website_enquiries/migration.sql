-- CreateEnum
CREATE TYPE "EnquiryTopic" AS ENUM ('GENERAL', 'ENROLMENT', 'FEES', 'TECHNICAL', 'OTHER');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'HANDLED', 'SPAM');

-- CreateTable
CREATE TABLE "enquiries" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "topic" "EnquiryTopic" NOT NULL DEFAULT 'GENERAL',
    "message" TEXT NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "handledById" UUID,
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "enquiries_status_createdAt_idx" ON "enquiries"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hand-written checks (see docs/database.md)
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_name_len" CHECK (char_length("name") BETWEEN 2 AND 120);
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_message_len" CHECK (char_length("message") BETWEEN 10 AND 4000);
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_handled_consistent" CHECK (("status" = 'NEW') = ("handledAt" IS NULL));
