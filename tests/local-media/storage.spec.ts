import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { S3Client } from "@aws-sdk/client-s3";
import { r2Adapter } from "../../src/modules/media/r2";
import config from "../../local-r2/wrangler.json";

const root = "http://127.0.0.1:8787/cdn-cgi/local/r2";
const bucket = config.r2_buckets[0];

test("Wrangler browser CORS, conditional PUT and signed headers", async ({ page }) => {
  // Use a real loopback origin so Chromium performs its normal local-network checks.
  await page.goto("/truyen-thong");
  const rejected = await fetch(root + "/s3/" + bucket.bucket_name + "/probe/cors", {
    method: "OPTIONS", redirect: "error", headers: {
      Origin: "https://untrusted.invalid", "Access-Control-Request-Method": "PUT",
      "Access-Control-Request-Headers": "content-type,if-none-match",
    },
  });
  expect(rejected.status).toBe(403);
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  session.on("Network.loadingFailed", e => console.log("Network", e.errorText, e.corsErrorStatus?.corsError));
  const preflights: number[] = [];
  session.on("Network.responseReceived", e => {
    if (e.type === "Preflight") preflights.push(e.response.status);
  });
  const client = new S3Client({
    region: "auto", forcePathStyle: true, endpoint: root + "/s3",
    requestChecksumCalculation: "WHEN_REQUIRED", credentials: bucket.local_dev.experimental_s3_credentials,
  });
  const store = r2Adapter(client, bucket.bucket_name);
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    canvas.getContext("2d")!.fillRect(1, 1, 8, 8);
    return Array.from(atob(canvas.toDataURL().split(",")[1]), c => c.charCodeAt(0));
  });
  const put = (url: string, bytes: number[], mime = "image/png") => page.evaluate(async args => {
    try {
      const res = await fetch(args.url, {
        method: "PUT", body: new Uint8Array(args.bytes),
        headers: { "Content-Type": args.mime, "If-None-Match": "*" }, redirect: "error",
      });
      return res.status;
    } catch { return 0; }
  }, { url, bytes, mime });
  const prefix = "probe/" + randomUUID();
  const key = prefix + "/image";
  const url = await store.sign(key, "image/png", png.length, new Date());
  const object = root + "/public/" + bucket.bucket_name + "/" + key;
  try {
    const first = await put(url, png);
    console.log("Preflight", preflights, "PUT", first);
    expect(first).toBe(200);
    const replay = await put(url, png.slice().reverse());
    const read = await fetch(object, { redirect: "error" });
    const unchanged = Buffer.from(await read.arrayBuffer()).equals(Buffer.from(png));
    console.log("Replay", replay, "GET", read.status, "unchanged", unchanged);
    expect([replay, read.status, unchanged]).toEqual([412, 200, true]);
    expect(preflights.some(n => n === 200 || n === 204)).toBe(true);
    for (const check of ["type", "size", "signature", "expired"]) {
      const other = prefix + "/" + check;
      const date = new Date(Date.now() - (check === "expired" ? 900000 : 0));
      const signed = new URL(await store.sign(other, "image/png", png.length, date));
      if (check === "signature") signed.searchParams.set("X-Amz-Signature", "0".repeat(64));
      const status = await put(signed.href, check === "size" ? png.slice(1) : png,
        check === "type" ? "image/jpeg" : "image/png");
      const absent = await store.head(other) === null;
      console.log(check, status, "absent", absent);
      expect(absent && [400, 403].includes(status)).toBe(true);
    }
  } finally {
    // Only remove test-owned probe objects. Never log provider errors or signed URLs.
    try { await store.remove(key); } finally { client.destroy(); }
  }
});
