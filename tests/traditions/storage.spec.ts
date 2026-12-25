import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { S3Client } from "@aws-sdk/client-s3";
import { require as loadTs } from "tsx/cjs/api";
import config from "../../local-r2/wrangler.json";
import { originals } from "../../src/modules/traditions/content";
import { r2Adapter } from "../../src/modules/media/r2";

const { withFixture }: typeof import("../auth-fixture") = loadTs("../auth-fixture.ts", __filename);
const { guard, testName }: typeof import("../../scripts/auth-target") = loadTs("../../scripts/auth-target.ts", __filename);
const { issueIntent, completeMedia, deleteMedia }: typeof import("../../src/modules/media/service") =
  loadTs("../../src/modules/media/service.ts", __filename);

test("isolated R2 signed upload for a tradition article", async () => {
  const bucket = config.r2_buckets[0];
  expect(bucket.remote).toBe(false);
  const client = new S3Client({
    endpoint: "http://127.0.0.1:18789/cdn-cgi/local/r2/s3", region: "auto", forcePathStyle: true,
    credentials: bucket.local_dev.experimental_s3_credentials, requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const storage = r2Adapter(client, bucket.bucket_name);
  const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  try {
    await withFixture(async db => {
      const slug = "test-" + randomUUID();
      const { id } = await db.traditionArticle.create({ data: { ...originals[0], slug } });
      try {
        const { data } = await issueIntent(db, { traditionId: id, mediaType: "IMAGE", mimeType: "image/png",
          sizeBytes: bytes.length, altText: "Tệp kiểm thử" }, storage);
        const put = () => fetch(data.uploadUrl, { method: "PUT", body: bytes, headers: data.requiredHeaders, redirect: "error" });
        expect((await put()).ok).toBe(true);
        expect((await put()).status).toBe(412);
        expect((await completeMedia(db, data.mediaId, storage, id)).data.status).toBe("READY");
        expect((await deleteMedia(db, data.mediaId, storage, id)).status).toBe(202);
      } finally {
        await guard(db, testName);
        // Test teardown only. The application never shortens the signed URL lifetime.
        for (const file of await db.siteMedia.findMany({ where: { traditionId: id } })) {
          expect(await storage.remove(file.objectKey)).toBe(true);
        }
        await db.siteMedia.deleteMany({ where: { traditionId: id } });
        await db.traditionArticle.delete({ where: { id, slug } });
      }
    });
  } finally { client.destroy(); }
});
