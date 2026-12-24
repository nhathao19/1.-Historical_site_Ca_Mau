import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mediaUrl, localPublic, localRoot, DeliveryUnavailable } from "../../src/modules/media/delivery";
import { safeMedia } from "../../src/modules/learning/catalog";
import { configuredStorage } from "../../src/modules/media/r2";

const key = "media/" + randomUUID();
const url = localPublic + key;
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_LOCAL_R2", "1");
  for (const name of ["R2_BUCKET", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "MEDIA_DELIVERY_ORIGIN"]) {
    vi.stubEnv(name, "");
  }
});
afterEach(() => vi.unstubAllEnvs());

test("local S3 path and public prefix are fixed, including bucket and key", async () => {
  const storage = configuredStorage()!;
  try {
    const signed = new URL(await storage.sign(key, "image/png", 11, new Date()));
    expect(signed.origin + signed.pathname === localRoot + "/s3/ca-mau-demo/" + key).toBe(true);
    expect(mediaUrl(undefined, key)).toBe(url);
    expect(safeMedia(url)).toBe(url);
    for (const input of [url.replace("127.0.0.1", "localhost"), url.replace("8787", "8788"),
      url.replace("127.0.0.1", "127.0.0.1.example.org"), url.replace("127.", "user@127."),
      url.replace("public", "s3"), url.replace("ca-mau-demo", "another"),
      url.replace("media/", "media/../"), url + "?query", url + "#fragment", "https://other.invalid/a"]) {
      expect(safeMedia(input)).toBeNull();
    }
    expect(() => mediaUrl(undefined, "media/../x")).toThrow(DeliveryUnavailable);
    expect(() => mediaUrl("https://other.invalid", key)).toThrow(DeliveryUnavailable);
  } finally { storage.close(); }
});

test.each(["production", "test"])("local flag is blocked in %s", mode => {
  vi.stubEnv("NODE_ENV", mode);
  expect(configuredStorage()).toBeUndefined();
  expect(() => mediaUrl(undefined, key)).toThrow(DeliveryUnavailable);
  expect(safeMedia(url)).toBeNull();
});

test("production without opt-in remains HTTPS only", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_LOCAL_R2", "");
  expect(safeMedia(url)).toBeNull();
  expect(() => mediaUrl("http://127.0.0.1:8787", key)).toThrow(DeliveryUnavailable);
  const remote = mediaUrl("https://delivery.invalid", key);
  expect(safeMedia(remote)).toBe(remote);
});

test("ambiguous or invalid local config never selects a real account", () => {
  vi.stubEnv("R2_ACCOUNT_ID", "a".repeat(32));
  vi.stubEnv("R2_BUCKET", "offline-test");
  vi.stubEnv("R2_ACCESS_KEY_ID", randomUUID());
  vi.stubEnv("R2_SECRET_ACCESS_KEY", randomUUID());
  expect(configuredStorage()).toBeUndefined();
  vi.stubEnv("NEXT_PUBLIC_LOCAL_R2", "yes");
  expect(configuredStorage()).toBeUndefined();
  expect(() => mediaUrl("https://delivery.invalid", key)).toThrow(DeliveryUnavailable);
  expect(safeMedia(url)).toBeNull();
});
