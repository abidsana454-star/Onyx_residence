-- P7 weeks 25–27: frames + views manager, masks per frame, lead notes + assignee, branding/content/notifications, draft/published

ALTER TYPE "FileKind" ADD VALUE IF NOT EXISTS 'FRAME';

ALTER TABLE "ProjectView" ADD COLUMN "frames" JSONB,
ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "Mask" ADD COLUMN "frame" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Mask_viewId_frame_idx" ON "Mask"("viewId", "frame");

ALTER TABLE "Lead" ADD COLUMN "assigneeId" TEXT,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX "Lead_assigneeId_idx" ON "Lead"("assigneeId");

CREATE TABLE "LeadNote" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadNote_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeadNote_leadId_createdAt_idx" ON "LeadNote"("leadId", "createdAt");
ALTER TABLE "LeadNote" ADD CONSTRAINT "LeadNote_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Project" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "previewToken" TEXT,
ADD COLUMN "branding" JSONB,
ADD COLUMN "content" JSONB,
ADD COLUMN "notifications" JSONB;
CREATE UNIQUE INDEX "Project_previewToken_key" ON "Project"("previewToken");
