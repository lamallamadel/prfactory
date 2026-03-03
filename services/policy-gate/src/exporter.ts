import fs from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

export type ExportTarget =
  | { kind: "local"; dir: string }
  | { kind: "s3"; bucket: string; prefix?: string; endpoint?: string; region?: string };

export async function exportJsonl(lines: string[], target: ExportTarget, fileName: string) {
  if (target.kind === "local") {
    await fs.mkdir(target.dir, { recursive: true });
    const outPath = path.join(target.dir, fileName);
    await fs.writeFile(outPath, lines.join("\n") + "\n", "utf-8");
    return { ok: true, location: outPath };
  }

  const client = new S3Client({
    region: target.region ?? "us-east-1",
    endpoint: target.endpoint,
    forcePathStyle: !!target.endpoint, // MinIO compatibility
    credentials: process.env.AWS_ACCESS_KEY_ID ? undefined : undefined
  });

  const key = `${target.prefix ?? ""}${fileName}`;
  await client.send(new PutObjectCommand({
    Bucket: target.bucket,
    Key: key,
    Body: Buffer.from(lines.join("\n") + "\n", "utf-8"),
    ContentType: "application/jsonl"
  }));
  return { ok: true, location: `s3://${target.bucket}/${key}` };
}
