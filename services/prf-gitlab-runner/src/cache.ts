import {
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  S3ServiceException
} from "@aws-sdk/client-s3";
import { Readable } from "stream";

export type CacheConfig = {
  endpoint?: string;
  region: string;
  bucket: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
  maxBytes: number;
};

export type CacheEntry = {
  key: string;
  paths: string[];
  policy: "pull-push" | "pull" | "push";
};

export function makeCacheClient(cfg: CacheConfig) {
  return new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint || undefined,
    forcePathStyle: !!cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey
    }
  });
}

export function normalizeCacheEntry(raw: any): CacheEntry | null {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const c of list) {
    const paths = (c?.paths ?? []).filter(Boolean);
    if (!paths.length) continue;
    const keyRaw = c?.key;
    const key =
      typeof keyRaw === "string"
        ? keyRaw
        : typeof keyRaw?.prefix === "string"
          ? keyRaw.prefix
          : "";
    if (!key) continue;
    const policy = (c?.policy ?? "pull-push") as "pull-push" | "pull" | "push";
    return { key, paths, policy };
  }
  return null;
}

export function cacheObjectKey(cfg: CacheConfig, tenantId: string, projectId: number | undefined, key: string) {
  const safeKey = key.replace(/[^A-Za-z0-9._/-]/g, "_");
  return `${cfg.prefix}/${tenantId}/project-${projectId ?? "unknown"}/${safeKey}.tar.gz`;
}

export async function downloadCache(
  client: S3Client,
  cfg: CacheConfig,
  tenantId: string,
  projectId: number | undefined,
  key: string
) {
  const objectKey = cacheObjectKey(cfg, tenantId, projectId, key);
  try {
    const out = await client.send(
      new GetObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey
      })
    );
    const buf = await bodyToBuffer(out.Body);
    if (!buf || buf.length === 0) return { hit: false, objectKey, archive: undefined as Buffer | undefined };
    if (buf.length > cfg.maxBytes) return { hit: false, objectKey, archive: undefined as Buffer | undefined, skipped: "too_large_download" as const };
    return { hit: true, objectKey, archive: buf };
  } catch (e: any) {
    if (e instanceof NoSuchKey) return { hit: false, objectKey, archive: undefined as Buffer | undefined };
    if (e instanceof S3ServiceException && e.name === "NoSuchKey") return { hit: false, objectKey, archive: undefined as Buffer | undefined };
    throw e;
  }
}

export async function uploadCache(
  client: S3Client,
  cfg: CacheConfig,
  tenantId: string,
  projectId: number | undefined,
  key: string,
  archive: Buffer
) {
  const objectKey = cacheObjectKey(cfg, tenantId, projectId, key);
  if (archive.length > cfg.maxBytes) return { uploaded: false, objectKey, skipped: "too_large_upload" as const };
  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: objectKey,
      Body: archive,
      ContentType: "application/gzip"
    })
  );
  return { uploaded: true, objectKey };
}

async function bodyToBuffer(body: any): Promise<Buffer | undefined> {
  if (!body) return undefined;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body.transformToByteArray === "function") {
    const arr = await body.transformToByteArray();
    return Buffer.from(arr);
  }
  if (body instanceof Readable) {
    const chunks: Buffer[] = [];
    for await (const chunk of body) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return Buffer.concat(chunks);
  }
  return undefined;
}
