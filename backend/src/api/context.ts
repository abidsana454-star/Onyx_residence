import { prisma } from "../lib/prisma.js";
import { TtlCache } from "./cache.js";
import { createPublicApi } from "./publicApi.js";
import { createPrismaRepository } from "./prismaRepository.js";
import { createMemoryRepository } from "./memoryRepository.js";
import { buildDataset } from "../seed/dataset.js";
import type { PublicRepository } from "./types.js";

/**
 * Process-wide singletons. Anything that changes project data (Excel import, future admin edits)
 * must call publicApi.invalidateProject(slug) afterwards.
 * PUBLIC_API_SOURCE=memory serves the demo dataset without a database (for quick demos).
 */
export const publicCache = new TtlCache();
let current: PublicRepository =
  process.env.PUBLIC_API_SOURCE === "memory" ? createMemoryRepository(buildDataset()) : createPrismaRepository(prisma);
/** Memory mode: server.ts swaps in the admin-inventory repository so admin edits reach the public API. */
export function setPublicRepository(r: PublicRepository) {
  current = r;
  publicCache.clear();
}
const repo: PublicRepository = {
  getProjectSnapshot: (slug) => current.getProjectSnapshot(slug),
  getUnitDetail: (slug, id) => current.getUnitDetail(slug, id),
};
export const publicApi = createPublicApi({
  repo,
  cache: publicCache,
  ttlMs: process.env.CACHE_TTL_SECONDS ? Number(process.env.CACHE_TTL_SECONDS) * 1000 : undefined,
});
