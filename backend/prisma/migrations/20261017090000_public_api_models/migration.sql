-- CreateEnum
CREATE TYPE "PlanKind" AS ENUM ('FLOOR_PLAN', 'FURNISHED_PLAN', 'SITE_PLAN');

-- AlterTable: Project (slug is backfilled from the name for existing rows)
ALTER TABLE "Project"
  ADD COLUMN "slug" TEXT,
  ADD COLUMN "tagline" TEXT,
  ADD COLUMN "logoUrl" TEXT,
  ADD COLUMN "heroImageUrl" TEXT,
  ADD COLUMN "primaryColor" TEXT NOT NULL DEFAULT '#0E1A2B',
  ADD COLUMN "accentColor" TEXT NOT NULL DEFAULT '#C3A06C';

UPDATE "Project"
SET "slug" = trim(both '-' from lower(regexp_replace("name", '[^a-zA-Z0-9]+', '-', 'g')));
UPDATE "Project" SET "slug" = 'project-' || "id" WHERE "slug" = '';

ALTER TABLE "Project" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX "Project_slug_key" ON "Project"("slug");

-- AlterTable: Unit
ALTER TABLE "Unit" ADD COLUMN "typeId" TEXT;

-- CreateTable
CREATE TABLE "UnitType" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rooms" INTEGER NOT NULL,

    CONSTRAINT "UnitType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "unitTypeId" TEXT NOT NULL,
    "kind" "PlanKind" NOT NULL DEFAULT 'FLOOR_PLAN',
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectView" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProjectView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mask" (
    "id" TEXT NOT NULL,
    "viewId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "points" JSONB NOT NULL,

    CONSTRAINT "Mask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnitType_projectId_idx" ON "UnitType"("projectId");
CREATE UNIQUE INDEX "UnitType_projectId_code_key" ON "UnitType"("projectId", "code");
CREATE INDEX "Plan_unitTypeId_idx" ON "Plan"("unitTypeId");
CREATE INDEX "ProjectView_projectId_idx" ON "ProjectView"("projectId");
CREATE UNIQUE INDEX "ProjectView_projectId_key_key" ON "ProjectView"("projectId", "key");
CREATE INDEX "Mask_viewId_idx" ON "Mask"("viewId");
CREATE INDEX "Mask_unitId_idx" ON "Mask"("unitId");
CREATE INDEX "Unit_typeId_idx" ON "Unit"("typeId");

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "UnitType"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UnitType" ADD CONSTRAINT "UnitType_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_unitTypeId_fkey" FOREIGN KEY ("unitTypeId") REFERENCES "UnitType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectView" ADD CONSTRAINT "ProjectView_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Mask" ADD CONSTRAINT "Mask_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "ProjectView"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Mask" ADD CONSTRAINT "Mask_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
