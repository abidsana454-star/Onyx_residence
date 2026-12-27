import { buildDataset, type Dataset } from "../seed/dataset.js";
import { createMemoryRepository } from "./memoryRepository.js";
import { TtlCache } from "./cache.js";
import { createPublicApi } from "./publicApi.js";
import type { PublicRepository } from "./types.js";

export const dataset: Dataset = buildDataset();
export const SLUG = dataset.project.slug;

/** Repository wrapper that counts calls (to prove caching works). */
export function countingRepo(inner: PublicRepository, delayMs = 0) {
  const calls = { snapshot: 0, detail: 0 };
  const wait = () => (delayMs ? new Promise((r) => setTimeout(r, delayMs)) : Promise.resolve());
  const repo: PublicRepository = {
    async getProjectSnapshot(slug) { calls.snapshot++; await wait(); return inner.getProjectSnapshot(slug); },
    async getUnitDetail(slug, id) { calls.detail++; await wait(); return inner.getUnitDetail(slug, id); },
  };
  return { repo, calls };
}

export function makeApi(ds: Dataset = dataset, opts: { now?: () => number; ttlMs?: number; notFoundTtlMs?: number } = {}) {
  const counted = countingRepo(createMemoryRepository(ds));
  const cache = new TtlCache({ now: opts.now });
  const api = createPublicApi({ repo: counted.repo, cache, ttlMs: opts.ttlMs, notFoundTtlMs: opts.notFoundTtlMs });
  return { api, cache, calls: counted.calls, repo: counted.repo };
}
