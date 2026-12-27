-- Privacy: projects can be PUBLIC (client's public link) or PRIVATE (signed-in members of that organisation only)
CREATE TYPE "ProjectVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
ALTER TABLE "Project" ADD COLUMN "visibility" "ProjectVisibility" NOT NULL DEFAULT 'PUBLIC';
