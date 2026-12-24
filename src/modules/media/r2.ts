import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { lifetimeSeconds, type MediaStorage } from "./storage";

export function r2Adapter(client: S3Client, Bucket: string): MediaStorage {
  async function head(Key: string) {
    try {
      const result = await client.send(new HeadObjectCommand({ Bucket, Key }));
      return { bytes: result.ContentLength, mime: result.ContentType };
    } catch (error) {
      if (error instanceof Error && ["NotFound", "NoSuchKey"].includes(error.name) &&
          "$metadata" in error && (error.$metadata as { httpStatusCode?: number })?.httpStatusCode === 404) {
        return null;
      }
      throw error;
    }
  }
  return {
    sign(Key, ContentType, ContentLength, signingDate) {
      const put = new PutObjectCommand({ Bucket, Key, ContentType, ContentLength, IfNoneMatch: "*" });
      return getSignedUrl(client, put, {
        expiresIn: lifetimeSeconds, signingDate,
        signableHeaders: new Set(["content-type", "if-none-match", "content-length"]),
      });
    },
    head,
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
      return await head(Key) === null;
    },
  };
}

export function configuredStorage() {
  const { R2_ACCOUNT_ID: account, R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!account || !/^[a-f0-9]{32}$/.test(account) || !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
      !accessKeyId || !secretAccessKey || /\s/.test(accessKeyId + secretAccessKey)) return;

  const client = new S3Client({
    region: "auto", endpoint: "https://" + account + ".r2.cloudflarestorage.com",
    forcePathStyle: true, credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED", maxAttempts: 2,
    requestHandler: { connectionTimeout: 3000, requestTimeout: 8000, throwOnRequestTimeout: true },
  });
  return { ...r2Adapter(client, bucket), close: () => client.destroy() };
}

export async function withStorage<T>(run: (storage?: MediaStorage) => Promise<T>) {
  const storage = configuredStorage();
  try { return await run(storage); }
  finally { storage?.close(); }
}
