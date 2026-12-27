import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

/**
 * Where big project files (3D models, 360° panoramas, plans) live.
 *
 * Files never go into the database or the website bundle — only their key (path) is saved.
 * Uploads are multipart: the browser sends the file in parts straight to the storage,
 * so a 5 GB model works the same as a 5 MB one, and a broken connection resumes from the last part.
 *
 *   STORAGE_DRIVER=local (default) → files in STORAGE_DIR (./storage); parts go through this API.
 *   STORAGE_DRIVER=r2              → Cloudflare R2 (S3 compatible); parts go straight from the browser to R2.
 */
export type PartTarget = { n: number; url: string; method: "PUT" };
export type DonePart = { n: number; etag: string; size?: number };

export interface StorageDriver {
  readonly kind: "local" | "r2";
  /** Recommended part size (bytes). S3/R2 parts must be ≥ 5 MB (except the last) and at most 10 000 per file. */
  partSize(fileSize: number): number;
  startMultipart(key: string, contentType: string): Promise<string>;
  /** URLs the browser PUTs each part to. `fileId` is only used by the local driver's own route. */
  partTargets(key: string, uploadId: string, fileId: string, parts: number[]): Promise<PartTarget[]>;
  listParts(key: string, uploadId: string): Promise<DonePart[]>;
  complete(key: string, uploadId: string, parts: DonePart[]): Promise<{ size: number }>;
  abort(key: string, uploadId: string): Promise<void>;
  remove(key: string): Promise<void>;
  /** First bytes of a stored file (to read a GLB's node names). */
  head(key: string, bytes: number): Promise<Buffer>;
  /** A download URL that stops working after `ttlSeconds` (privacy: links can't be passed on for long). */
  signedGetUrl(key: string, fileId: string, ttlSeconds: number, apiBase: string): Promise<string>;
  /* P9 automation: generated files (image sizes, PDFs, masks) and storage cleanup */
  /** Write a whole (small) file. */
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Read a whole file into memory (images up to a few hundred MB). */
  read(key: string): Promise<Buffer>;
  /** Keys under a prefix, with their size (storage cleanup). */
  list(prefix: string): Promise<{ key: string; size: number }[]>;
  /** Move a file (cleanup → trash and back). */
  move(from: string, to: string): Promise<void>;
}

const MB = 1024 * 1024;
const MAX_PARTS = 10_000;
export const partSizeFor = (fileSize: number, min: number) => Math.max(min, Math.ceil(fileSize / MAX_PARTS / MB) * MB);

/* ---------------- signed links (local driver + file route) ---------------- */
function secret() {
  const s = process.env.AUTH_SECRET ?? "";
  if (s.length < 32) throw new Error("AUTH_SECRET must be set (32+ random characters)");
  return s;
}
export function signLink(scope: string, exp: number) {
  return createHmac("sha256", secret()).update(`${scope}|${exp}`).digest("base64url");
}
export function checkLink(scope: string, exp: number, sig: string, now = Date.now()) {
  if (!Number.isFinite(exp) || exp * 1000 < now || !sig) return false;
  const a = Buffer.from(signLink(scope, exp));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
const expIn = (s: number) => Math.floor(Date.now() / 1000) + s;

/* ---------------- local disk ---------------- */
export function localDriver(root = process.env.STORAGE_DIR || path.resolve("storage")): StorageDriver & { partPath(uploadId: string, n: number): string; writePart(uploadId: string, n: number, body: Readable): Promise<DonePart>; open(key: string, start?: number, end?: number): Readable; size(key: string): Promise<number>; } {
  const safe = (key: string) => {
    const p = path.resolve(root, key);
    if (!p.startsWith(path.resolve(root) + path.sep)) throw new Error("bad key");
    return p;
  };
  const partsDir = (uploadId: string) => {
    if (!/^[a-f0-9]{32}$/.test(uploadId)) throw new Error("bad upload id");
    return path.join(root, ".parts", uploadId);
  };
  const partPath = (uploadId: string, n: number) => path.join(partsDir(uploadId), String(n).padStart(5, "0"));
  return {
    kind: "local",
    partSize: (size) => partSizeFor(size, 8 * MB),
    async startMultipart() {
      const id = randomBytes(16).toString("hex");
      await fs.mkdir(partsDir(id), { recursive: true });
      return id;
    },
    async partTargets(_key, uploadId, fileId, parts) {
      const exp = expIn(24 * 3600);
      return parts.map((n) => ({ n, method: "PUT" as const, url: `/api/uploads/${fileId}/parts/${n}?exp=${exp}&sig=${signLink(`part|${fileId}|${uploadId}|${n}`, exp)}` }));
    },
    partPath,
    async writePart(uploadId, n, body) {
      await fs.mkdir(partsDir(uploadId), { recursive: true });
      const tmp = partPath(uploadId, n) + ".tmp";
      const hash = createHash("md5");
      let size = 0;
      body.on("data", (c: Buffer) => {
        hash.update(c);
        size += c.length;
      });
      await pipeline(body, createWriteStream(tmp));
      await fs.rename(tmp, partPath(uploadId, n)); // a part only counts once it is complete
      return { n, etag: `"${hash.digest("hex")}"`, size };
    },
    async listParts(_key, uploadId) {
      let names: string[] = [];
      try {
        names = await fs.readdir(partsDir(uploadId));
      } catch {
        return [];
      }
      const out: DonePart[] = [];
      for (const f of names.filter((x) => /^\d{5}$/.test(x)).sort()) {
        const st = await fs.stat(path.join(partsDir(uploadId), f));
        out.push({ n: Number(f), etag: "", size: st.size });
      }
      return out;
    },
    async complete(key, uploadId, parts) {
      const dest = safe(key);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      const sorted = [...parts].sort((a, b) => a.n - b.n);
      const out = createWriteStream(dest + ".tmp");
      let size = 0;
      for (const p of sorted) {
        const src = partPath(uploadId, p.n);
        size += (await fs.stat(src)).size;
        await pipeline(createReadStream(src), out, { end: false });
      }
      await new Promise<void>((ok, bad) => out.end((e?: Error | null) => (e ? bad(e) : ok())));
      await fs.rename(dest + ".tmp", dest);
      await fs.rm(partsDir(uploadId), { recursive: true, force: true });
      return { size };
    },
    async abort(_key, uploadId) {
      await fs.rm(partsDir(uploadId), { recursive: true, force: true });
    },
    async remove(key) {
      await fs.rm(safe(key), { force: true });
    },
    async head(key, bytes) {
      const fh = await fs.open(safe(key), "r");
      try {
        const buf = Buffer.alloc(bytes);
        const { bytesRead } = await fh.read(buf, 0, bytes, 0);
        return buf.subarray(0, bytesRead);
      } finally {
        await fh.close();
      }
    },
    async signedGetUrl(_key, fileId, ttl, apiBase) {
      const exp = expIn(ttl);
      return `${apiBase}/api/files/${fileId}?exp=${exp}&sig=${signLink(`file|${fileId}`, exp)}`;
    },
    async put(key, body) {
      const dest = safe(key);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest + ".tmp", body);
      await fs.rename(dest + ".tmp", dest);
    },
    read: (key) => fs.readFile(safe(key)),
    async list(prefix) {
      const base = path.resolve(root);
      const start = path.resolve(root, prefix || ".");
      if (start !== base && !start.startsWith(base + path.sep)) throw new Error("bad prefix");
      const out: { key: string; size: number }[] = [];
      const walk = async (dir: string) => {
        let entries: import("node:fs").Dirent[] = [];
        try {
          entries = await fs.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of entries) {
          const full = path.join(dir, e.name);
          if (e.name === ".parts" || e.name.endsWith(".tmp")) continue;
          if (e.isDirectory()) await walk(full);
          else out.push({ key: path.relative(base, full).split(path.sep).join("/"), size: (await fs.stat(full)).size });
        }
      };
      await walk(start);
      return out;
    },
    async move(from, to) {
      const dest = safe(to);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.rename(safe(from), dest);
    },
    open: (key, start, end) => createReadStream(safe(key), start === undefined ? undefined : { start, end }),
    size: async (key) => (await fs.stat(safe(key))).size,
  };
}

/* ---------------- Cloudflare R2 (S3 API) ---------------- */
export async function r2Driver(): Promise<StorageDriver> {
  const need = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].filter((k) => !process.env[k]);
  if (need.length) throw new Error(`STORAGE_DRIVER=r2 needs ${need.join(", ")} in .env`);
  const s3 = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  const Bucket = process.env.R2_BUCKET!;
  const client = new s3.S3Client({
    region: "auto",
    endpoint: process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  });
  return {
    kind: "r2",
    partSize: (size) => partSizeFor(size, 16 * MB),
    async startMultipart(key, contentType) {
      const r = await client.send(new s3.CreateMultipartUploadCommand({ Bucket, Key: key, ContentType: contentType }));
      return r.UploadId!;
    },
    async partTargets(key, uploadId, _fileId, parts) {
      return Promise.all(
        parts.map(async (n) => ({
          n,
          method: "PUT" as const,
          url: await getSignedUrl(client, new s3.UploadPartCommand({ Bucket, Key: key, UploadId: uploadId, PartNumber: n }), { expiresIn: 24 * 3600 }),
        }))
      );
    },
    async listParts(key, uploadId) {
      const out: DonePart[] = [];
      let marker: string | undefined;
      do {
        const r = await client.send(new s3.ListPartsCommand({ Bucket, Key: key, UploadId: uploadId, PartNumberMarker: marker }));
        for (const p of r.Parts ?? []) out.push({ n: p.PartNumber!, etag: p.ETag ?? "", size: p.Size });
        marker = r.IsTruncated ? String(r.NextPartNumberMarker) : undefined;
      } while (marker);
      return out;
    },
    async complete(key, uploadId, parts) {
      await client.send(
        new s3.CompleteMultipartUploadCommand({
          Bucket, Key: key, UploadId: uploadId,
          MultipartUpload: { Parts: [...parts].sort((a, b) => a.n - b.n).map((p) => ({ PartNumber: p.n, ETag: p.etag })) },
        })
      );
      const h = await client.send(new s3.HeadObjectCommand({ Bucket, Key: key }));
      return { size: Number(h.ContentLength ?? 0) };
    },
    async abort(key, uploadId) {
      await client.send(new s3.AbortMultipartUploadCommand({ Bucket, Key: key, UploadId: uploadId })).catch(() => undefined);
    },
    async remove(key) {
      await client.send(new s3.DeleteObjectCommand({ Bucket, Key: key }));
    },
    async head(key, bytes) {
      const r = await client.send(new s3.GetObjectCommand({ Bucket, Key: key, Range: `bytes=0-${bytes - 1}` }));
      return Buffer.from(await r.Body!.transformToByteArray());
    },
    async signedGetUrl(key, _fileId, ttl) {
      return getSignedUrl(client, new s3.GetObjectCommand({ Bucket, Key: key }), { expiresIn: ttl });
    },
    async put(key, body, contentType) {
      await client.send(new s3.PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
    },
    async read(key) {
      const r = await client.send(new s3.GetObjectCommand({ Bucket, Key: key }));
      return Buffer.from(await r.Body!.transformToByteArray());
    },
    async list(prefix) {
      const out: { key: string; size: number }[] = [];
      let token: string | undefined;
      do {
        const r = await client.send(new s3.ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken: token }));
        for (const o of r.Contents ?? []) out.push({ key: o.Key!, size: Number(o.Size ?? 0) });
        token = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (token);
      return out;
    },
    async move(from, to) {
      await client.send(new s3.CopyObjectCommand({ Bucket, Key: to, CopySource: `${Bucket}/${encodeURIComponent(from).replace(/%2F/g, "/")}` }));
      await client.send(new s3.DeleteObjectCommand({ Bucket, Key: from }));
    },
  };
}

export async function storageFromEnv(): Promise<StorageDriver> {
  return process.env.STORAGE_DRIVER === "r2" ? r2Driver() : localDriver();
}
