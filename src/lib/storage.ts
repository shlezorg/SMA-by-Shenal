import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, type Env } from "@/lib/env";
import type { UploadType } from "@/modules/teaching/file-rules";

export { isUploadType, MAX_UPLOAD_BYTES, UPLOAD_TYPES, type UploadType } from "@/modules/teaching/file-rules";

/**
 * Private file storage on Cloudflare R2 (S3-compatible). Files are never
 * public: the browser uploads with a short-lived signed PUT URL, and every
 * download goes through /api/files/[id], which checks permission and then
 * redirects to a short-lived signed GET URL.
 */

export function isStorageConfigured(e: Env = env()): boolean {
  return !!(e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY && e.R2_BUCKET && (e.R2_ACCOUNT_ID || e.R2_ENDPOINT));
}

let client: S3Client | undefined;
function s3(e: Env = env()) {
  if (!isStorageConfigured(e)) throw new Error("File storage is not configured (R2_* variables).");
  client ??= new S3Client({
    region: "auto",
    endpoint: e.R2_ENDPOINT ?? `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: !!e.R2_ENDPOINT,
    // Newer SDKs add CRC32 checksums to presigned uploads by default, which a
    // browser PUT cannot match; only send checksums when an operation needs one.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: e.R2_ACCESS_KEY_ID!, secretAccessKey: e.R2_SECRET_ACCESS_KEY! },
  });
  return { client, bucket: e.R2_BUCKET! };
}

export async function presignUpload(key: string, contentType: UploadType, expiresIn = 300) {
  const { client, bucket } = s3();
  return getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }), { expiresIn });
}

export async function headObject(key: string): Promise<{ size: number; contentType: string | undefined } | null> {
  const { client, bucket } = s3();
  try {
    const r = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { size: r.ContentLength ?? 0, contentType: r.ContentType };
  } catch (e) {
    if ((e as { name?: string }).name === "NotFound" || (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}

export async function deleteObject(key: string) {
  const { client, bucket } = s3();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function presignDownload(key: string, fileName: string, inline: boolean, expiresIn = 120) {
  const { client, bucket } = s3();
  const disposition = `${inline ? "inline" : "attachment"}; filename="${fileName.replace(/"/g, "")}"`;
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: disposition }), { expiresIn });
}

/** The storage operations the teaching module needs (lets tests pass a fake). */
export const r2Storage = { presignUpload, headObject, deleteObject };
