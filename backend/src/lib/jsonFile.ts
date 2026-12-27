import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

/**
 * Small JSON document on disk for memory mode (demo without a database).
 * Reads once at start-up, writes are queued and atomic (temp file + rename), so a crash never leaves half a file.
 */
export function jsonFile<T>(file: string | null, fallback: () => T) {
  let data: T = fallback();
  if (file) {
    try {
      data = { ...fallback(), ...(JSON.parse(fs.readFileSync(file, "utf8")) as T) };
    } catch {
      /* first run or unreadable file → start from the fallback */
    }
  }
  let queue: Promise<void> = Promise.resolve();
  let timer: NodeJS.Timeout | null = null;
  const flush = () => {
    if (!file) return Promise.resolve();
    queue = queue.then(async () => {
      await fsp.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fsp.writeFile(tmp, JSON.stringify(data));
      await fsp.rename(tmp, file);
    }).catch((e) => console.error(`[storage] could not write ${file}:`, e));
    return queue;
  };
  return {
    get: () => data,
    /** Schedule a write (changes within 150 ms are written together). */
    save() {
      if (!file) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void flush();
      }, 150);
    },
    flush,
  };
}

export const storageDir = () => process.env.STORAGE_DIR || path.resolve("storage");
