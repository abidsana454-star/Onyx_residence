import { PrismaClient } from "@prisma/client";
import { buildDataset } from "../src/seed/dataset.js";
import { hashPassword } from "../src/auth/password.js";

const prisma = new PrismaClient();

async function main() {
  const ds = buildDataset();
  // SEED_DEMO_UNITS=0 → only the organisation, the admin and an empty project shell (production pilot:
  // the real units come from units.xlsx through tools/pilot, which also creates the client's sections)
  const demo = process.env.SEED_DEMO_UNITS !== "0";

  // Re-seeding replaces the project (everything below it is deleted by cascade) — refuse that on a live database
  const existing = await prisma.project.findFirst({ where: { OR: [{ slug: ds.project.slug }, { name: ds.project.name }] }, select: { id: true } });
  if (existing && process.env.NODE_ENV === "production" && process.env.SEED_FORCE !== "1") {
    throw new Error("Project already exists — seeding would DELETE its units and leads. Set SEED_FORCE=1 only if that is really wanted.");
  }
  await prisma.project.deleteMany({ where: { OR: [{ slug: ds.project.slug }, { name: ds.project.name }] } });

  // Organisation + first super admin (from .env: SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD)
  const org = await prisma.organization.upsert({
    where: { slug: "onyx-renders" },
    update: {},
    create: { name: "Onyx Renders", slug: "onyx-renders" },
  });
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@onyxrenders.com").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminPassword) {
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { passwordHash: await hashPassword(adminPassword), role: "SUPER_ADMIN" },
      create: { email: adminEmail, name: "Onyx Renders Admin", role: "SUPER_ADMIN", organizationId: org.id, passwordHash: await hashPassword(adminPassword) },
    });
    console.log(`Admin user: ${adminEmail}`);
  } else console.log("SEED_ADMIN_PASSWORD not set — no admin user created");

  await prisma.project.create({
    data: {
      ...ds.project,
      organizationId: org.id,
      ...(demo ? { buildings: { create: ds.buildings }, views: { create: ds.views } } : {}),
      unitTypes: {
        create: ds.types.map((t) => ({
          ...t,
          plans: { create: ds.plans.filter((pl) => pl.typeId === t.id).map(({ typeId: _t, ...pl }) => pl) },
        })),
      },
    },
  });

  if (demo) {
    await prisma.unit.createMany({ data: ds.units });
    await prisma.mask.createMany({ data: ds.masks });
  } else console.log("SEED_DEMO_UNITS=0 — empty project (import the pilot's units.xlsx next)");

  const byStatus = await prisma.unit.groupBy({ by: ["status"], _count: true });
  console.log(`Project: ${ds.project.name} (/${ds.project.slug})`);
  console.log(`Sections: ${ds.buildings.length} | Types: ${ds.types.length} | Views: ${ds.views.length}`);
  console.log(`Units: ${ds.units.length} | Masks: ${ds.masks.length}`);
  console.log(byStatus.map((s) => `${s.status}: ${s._count}`).join(" | "));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
