import { test, expect, type Page } from "@playwright/test";
import { require as loadTs } from "tsx/cjs/api";
import { localPublic, localRoot, localBucket, demoKey } from "../../src/modules/media/delivery";
import { cleanupDelayMs } from "../../src/modules/media/storage";

const { withFixture }: typeof import("../auth-fixture") = loadTs("../auth-fixture.ts", __filename);
const { withCommunes }: typeof import("../admin-sites/fixture") = loadTs("../admin-sites/fixture.ts", __filename);

async function fixtures(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 108;
    const ctx = canvas.getContext("2d")!;
    const stream = canvas.captureStream(15);
    if (stream.getAudioTracks().length) throw Error();
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const finished = new Promise<void>(resolve => { recorder.onstop = () => resolve(); });
    recorder.start();
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = "#075aa8";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#f4c44d";
      ctx.fillRect(4 + 4 * i, 25, 36, 60);
      await new Promise(resolve => setTimeout(resolve, 70));
    }
    recorder.stop();
    await finished;
    stream.getTracks().forEach(track => track.stop());
    return {
      image: Array.from(atob(canvas.toDataURL().split(",")[1]), c => c.charCodeAt(0)),
      video: Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())),
    };
  });
}

test("admin to learner via real local R2, including expiry and retry", async ({ page, baseURL }) => {
  test.setTimeout(480000);
  const root = "/api/admin/media/";
  const headers = { Origin: baseURL!, "Content-Type": "application/json", "X-Admin-Request": "1" };
  const request = page.request;
  const mutate = async (path: string, status: number, data = {}, method = "POST") => {
    const res = await request.fetch(root + path, { headers, method, data });
    expect(res.status()).toBe(status);
    expect(res.headers()["cache-control"]).toContain("no-store");
    return res.json();
  };
  await page.goto("/");
  const { image, video } = await fixtures(page);
  await mutate("upload-intents", 401);
  await withFixture(async (db, username, password) => {
    expect((await request.post("/api/admin/auth/login", { headers, data: { username, password } })).status()).toBe(200);
    const bad = await request.post(root + "upload-intents", { headers: { ...headers, Origin: "https://wrong.invalid" }, data: {} });
    expect(bad.status()).toBe(403);
    console.log("Auth 401; CSRF 403; test login 200");
    await withCommunes(db, async ([communeId], slug) => {
      const site = await db.site.create({ data: { communeId, name: slug, slug } });
      const area = await db.commune.findUniqueOrThrow({ where: { id: communeId } });
      const detail = async () => (await (await request.get("/api/sites/" + slug)).json()).data;
      const cover = async () => (await (await request.get("/api/communes/" + area.slug + "/sites?limit=20")).json()).items[0].coverImageUrl;
      async function upload(bytes: number[], isVideo = false) {
        const mimeType = isVideo ? "video/webm" : "image/png";
        const { data } = await mutate("upload-intents", 201, {
          siteId: site.id, mediaType: isVideo ? "VIDEO" : "IMAGE", sizeBytes: bytes.length, mimeType,
        });
        const row = await db.siteMedia.findUniqueOrThrow({ where: { id: data.mediaId, siteId: site.id } });
        expect(row.status === "PENDING" && demoKey(row.objectKey)).toBe(true);
        const url = new URL(data.uploadUrl);
        expect(url.origin + url.pathname === localRoot + "/s3/" + localBucket + "/" + row.objectKey).toBe(true);
        expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
        expect(url.searchParams.get("X-Amz-SignedHeaders")?.split(";")).toEqual(
          expect.arrayContaining(["content-type", "content-length", "if-none-match"]));
        expect(data.requiredHeaders).toEqual({ "Content-Type": mimeType, "If-None-Match": "*" });
        expect((await mutate(row.id + "/complete", 409)).error.code).toBe("UPLOAD_NOT_FOUND");
        const status = await page.evaluate(async args => (await fetch(args.url, {
          method: "PUT", redirect: "error", headers: args.headers, body: new Uint8Array(args.bytes),
        })).status, { url: data.uploadUrl as string, headers: data.requiredHeaders as Record<string,string>, bytes });
        expect(status).toBe(200);
        const src = localPublic + row.objectKey;
        const head = await fetch(src, { method: "HEAD", redirect: "error" });
        expect(head.status).toBe(200);
        expect(head.headers.get("content-type")).toBe(mimeType);
        expect(Number(head.headers.get("content-length"))).toBe(bytes.length);
        return { ...row, src };
      }
      const photo = await upload(image);
      const clip = await upload(video, true);
      const mismatch = await upload(image);
      expect((await detail()).media).toHaveLength(0);
      expect(await cover()).toBeNull();
      // Simulate a discrepancy after a correctly signed PUT, only on this test-owned row.
      await db.siteMedia.update({ where: { id: mismatch.id, siteId: site.id, status: "PENDING" },
        data: { sizeBytes: mismatch.sizeBytes + BigInt(1) } });
      expect((await mutate(mismatch.id + "/complete", 422)).error.code).toBe("UPLOAD_METADATA_MISMATCH");
      expect((await db.siteMedia.findUniqueOrThrow({ where: { id: mismatch.id } })).status).toBe("FAILED");
      expect((await detail()).media).toHaveLength(0);
      for (const row of [photo, clip]) expect((await mutate(row.id + "/complete", 200)).data.status).toBe("READY");
      expect(await cover() === photo.src).toBe(true);
      const published = (await detail()).media;
      expect(published).toHaveLength(2);
      console.log("HEAD sizes and types OK; missing 409; mismatch FAILED 422; READY only in list/detail");
      const partial = await fetch(clip.src, { headers: { Range: "bytes=0-31" }, redirect: "error" });
      expect(partial.status).toBe(206);
      expect(partial.headers.get("content-range")).toBe("bytes 0-31/" + video.length);
      expect(Array.from(new Uint8Array(await partial.arrayBuffer()))).toEqual(video.slice(0, 32));
      await page.goto("/di-tich/" + slug);
      const img = page.locator("article img");
      await img.scrollIntoViewIfNeeded({ timeout: 12000 });
      await expect.poll(() => img.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBe(192);
      const player = page.locator("article video[controls]");
      const playback = await player.evaluate(async node => {
        const el = node as HTMLVideoElement;
        el.muted = true;
        await el.play();
        await new Promise<void>(resolve => el.addEventListener("timeupdate", () => resolve(), { once: true }));
        const played = el.currentTime > 0;
        el.pause();
        const seek = new Promise<void>(resolve => el.addEventListener("seeked", () => resolve(), { once: true }));
        el.currentTime = 1.25;
        await Promise.race([seek, new Promise(resolve => setTimeout(resolve, 4000))]);
        return { width: el.videoWidth, played, sought: !el.seeking && Math.abs(el.currentTime - 1.25) < 0.15 };
      }, undefined, { timeout: 15000 });
      console.log("Browser PNG width 192; range 206; video", playback);
      expect(playback).toEqual({ width: 192, played: true, sought: true });
      const rows = [photo, clip, mismatch];
      for (const row of rows) {
        expect((await mutate(row.id, 202, {}, "DELETE")).data.status).toBe("PENDING");
        expect((await fetch(row.src, { method: "HEAD" })).status).toBe(200);
      }
      expect((await detail()).media).toHaveLength(0);
      expect(await cover()).toBeNull();
      const wait = Math.max(...rows.map(r => r.createdAt.getTime())) + cleanupDelayMs + 1500 - Date.now();
      console.log("DELETE 202; hidden, old URLs still 200; real wait seconds", Math.ceil(wait / 1000));
      await new Promise(resolve => setTimeout(resolve, wait));
      for (const row of rows) {
        expect((await mutate(row.id, 200, {}, "DELETE")).data.status).toBe("COMPLETED");
        for (const method of ["HEAD", "GET"]) expect((await fetch(row.src, { method })).status).toBe(404);
        expect((await db.siteMedia.findUniqueOrThrow({ where: { id: row.id } })).objectDeletedAt).not.toBeNull();
      }
      console.log("Retry 200; all three HEAD and GET 404");
    });
  });
});
