-- Projects can be added / edited from the admin panel (name, city, image, floors, masterplan pins)
ALTER TABLE "Project" ADD COLUMN "city" TEXT;
ALTER TABLE "Project" ADD COLUMN "floors" INTEGER NOT NULL DEFAULT 6;
ALTER TABLE "Project" ADD COLUMN "hotspots" JSONB;
ALTER TABLE "Project" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
