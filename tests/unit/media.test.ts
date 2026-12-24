import { randomBytes, randomUUID } from "node:crypto";
import { DeleteObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mediaBody } from "../../src/modules/media/http";
import { intentInput, mediaPatch } from "../../src/modules/media/input";
import { configuredStorage, r2Adapter } from "../../src/modules/media/r2";

vi.mock("../../src/modules/auth/runtime", () => ({ currentAdmin: vi.fn() }));

const input = { siteId: randomUUID(), mediaType: "IMAGE", mimeType: "image/jpeg", sizeBytes: 10 };
beforeEach(() => {
  vi.stubEnv("MEDIA_IMAGE_MAX_BYTES", "10");
  vi.stubEnv("MEDIA_VIDEO_MAX_BYTES", "50");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test("strict media allowlist and deployment caps", () => {
  for (const mimeType of ["image/jpeg", "image/png", "image/webp"]) {
    expect(intentInput({ ...input, mimeType }).mimeType).toBe(mimeType);
  }
  for (const mimeType of ["video/mp4", "video/webm"]) {
    const video = { ...input, mimeType, mediaType: "VIDEO", sizeBytes: 50 };
    expect(intentInput(video).sizeBytes).toBe(50);
    expect(() => intentInput({ ...video, sizeBytes: 51 })).toThrow(expect.objectContaining({ status: 413 }));
  }
  for (const mimeType of ["image/svg+xml", "video/mp4", "image/jpeg;foo"]) {
    expect(() => intentInput({ ...input, mimeType })).toThrow(expect.objectContaining({ status: 415 }));
  }
  vi.stubEnv("MEDIA_IMAGE_MAX_BYTES", "");
  expect(() => intentInput(input)).toThrow(expect.objectContaining({ status: 503 }));
});

test("no paths, metadata overrides or malformed fields", () => {
  for (const data of [{ fileName: "../x" }, { fileName: "a\\b" }, { fileName: "" }, { fileName: "x\n" },
    { objectKey: "x" }, { altText: "a".repeat(501) }, { siteId: "" }, { sizeBytes: 1.5 }, { sizeBytes: 0 },
    { mediaType: undefined }, { mimeType: null }, { sizeBytes: undefined }]) {
    expect(() => intentInput({ ...input, ...data })).toThrow();
  }
  for (const data of [{}, { displayOrder: -1 }, { displayOrder: 2147483648 }, { mediaType: "IMAGE" },
    { displayOrder: 1.1 }, { url: "x" }, { altText: 1 }, { status: "READY" }]) {
    expect(() => mediaPatch(data)).toThrow();
  }
  expect(mediaPatch({ altText: null }).altText).toBeNull();
  expect(mediaPatch({ displayOrder: 0 }).altText).toBeUndefined();
});

test("byte limit even without declared length and invalid JSON", async () => {
  const req = (body: string) => new Request("http://localhost", { method: "POST", body });
  await expect(mediaBody(req("đ".repeat(4097)))).rejects.toMatchObject({ status: 413 });
  await expect(mediaBody(req("{"))).rejects.toMatchObject({ status: 400 });
  await expect(mediaBody(req(""))).resolves.toEqual({});
});

test("offline SigV4 signs the exact R2 host, length, type and overwrite condition for five minutes", async () => {
  const account = randomBytes(16).toString("hex");
  vi.stubEnv("R2_ACCOUNT_ID", account);
  vi.stubEnv("R2_BUCKET", "offline-test");
  vi.stubEnv("R2_ACCESS_KEY_ID", randomBytes(16).toString("hex"));
  vi.stubEnv("R2_SECRET_ACCESS_KEY", randomBytes(32).toString("hex"));
  const storage = configuredStorage()!;
  const time = new Date();
  const signed = new URL(await storage.sign("media/test", "image/png", 42, time));
  expect(signed.origin === "https://" + account + ".r2.cloudflarestorage.com").toBe(true);
  expect(signed.pathname === "/offline-test/media/test").toBe(true);
  expect(signed.searchParams.get("X-Amz-SignedHeaders")?.split(";")).toEqual(
    expect.arrayContaining(["content-length", "content-type", "host", "if-none-match"]));
  expect(signed.searchParams.get("X-Amz-Expires")).toBe("300");
  expect(signed.searchParams.has("X-Amz-Signature")).toBe(true);
  expect([...signed.searchParams.keys()].some(k => k.includes("checksum"))).toBe(false);
  storage.close();
  vi.stubEnv("R2_ACCOUNT_ID", "invalid.example");
  expect(configuredStorage()).toBeUndefined();
});

test("offline SDK delete then HEAD requires confirmed absence, access and bucket failures propagate", async () => {
  const client = new S3Client({ region: "auto" });
  const send = vi.fn<(command: HeadObjectCommand | DeleteObjectCommand) => Promise<unknown>>();
  Object.defineProperty(client, "send", { value: send });
  const adapter = r2Adapter(client, "offline-test");
  const missing = (name: string) => Object.assign(new Error(), { name, $metadata: { httpStatusCode: 404 } });
  send.mockResolvedValueOnce({}).mockResolvedValueOnce({ ContentType: "image/png", ContentLength: 1 });
  expect(await adapter.remove("media/a")).toBe(false);
  expect(send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectCommand);
  expect(send.mock.calls[1][0]).toBeInstanceOf(HeadObjectCommand);
  for (const [command] of send.mock.calls) expect(command.input).toEqual({ Bucket: "offline-test", Key: "media/a" });
  send.mockResolvedValueOnce({}).mockRejectedValueOnce(missing("NotFound"));
  expect(await adapter.remove("media/a")).toBe(true);
  send.mockRejectedValueOnce(missing("NoSuchBucket")).mockRejectedValueOnce(new Error("denied"));
  await expect(adapter.head("media/a")).rejects.toThrow();
  await expect(adapter.remove("media/a")).rejects.toThrow();
  client.destroy();
});
