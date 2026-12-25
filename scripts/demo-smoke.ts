import { get } from "node:http";
import { version, type Commune, type Site } from "../src/modules/learning/catalog";
import { parseCollectionsPayload } from "../src/modules/learning/heritage-collections-validation";
import { demoKey, localPublic } from "../src/modules/media/delivery";

const app = 43120, worker = 8787;
const timeout = 15000;
type Reply = { status: number; type: string; location?: string; body: Buffer };

// Use fixed numeric destinations, no proxies, cookies or redirect handling.
function request(port: typeof app | typeof worker, path: string, image = false): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = get({
      hostname: "127.0.0.1", port, path, agent: false, signal: AbortSignal.timeout(timeout),
      headers: image ? { Range: "bytes=0-31" } : {},
    }, res => {
      const chunks: Buffer[] = [];
      let bytes = 0;
      res.on("error", reject);
      res.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 4 * 1024 * 1024) res.destroy(new Error());
        else chunks.push(chunk);
      });
      res.on("end", () => resolve({
        status: res.statusCode ?? 0, type: res.headers["content-type"]?.split(";")[0] ?? "",
        location: res.headers.location, body: Buffer.concat(chunks),
      }));
    });
    req.on("error", reject);
  });
}

function ensure(ok: unknown): asserts ok {
  if (!ok) throw Error();
}

function imageHeader({ status, type, body }: Reply) {
  if (status !== 206 && status !== 200) return false;
  const hex = body.subarray(0, 12).toString("hex");
  return (type === "image/jpeg" && hex.startsWith("ffd8ff")) ||
    (type === "image/png" && hex.startsWith("89504e470d0a1a0a")) ||
    (type === "image/webp" && /^52494646.{8}57454250$/.test(hex));
}

export async function smoke(read = request, log: (line: string) => void = console.log) {
  let passed = 0, total = 0;
  async function check(label: string, run: () => Promise<void>) {
    total++;
    try {
      await run();
      passed++;
      log("ĐẠT · " + label);
    } catch (error) {
      const reason = error instanceof Error && error.name === "AbortError" ? " · quá 15 giây" : "";
      log("LỖI · " + label + reason);
    }
  }
  async function text(path: string, type = "text/html") {
    const res = await read(app, path);
    ensure(res.status === 200 && res.type === type);
    return res.body.toString("utf8");
  }
  const pages = [
    ["Bản đồ", "/", "<title>Bản đồ di tích"],
    ["Tìm kiếm", "/tim-kiem", "<title>Tìm di tích"],
    ["Bộ sưu tập", "/bo-suu-tap", "<title>Bộ sưu tập di tích"],
    ["Truyền thống", "/truyen-thong", 'aria-label="Mục lục chuyên đề"'],
  ] as const;
  for (const [label, path, marker] of pages) {
    await check(label, async () => {
      const html = await text(path);
      ensure(html.includes("<main") && html.includes(marker));
    });
  }
  await check("64 địa bàn", async () => {
    const rows: Commune[] = JSON.parse(await text("/api/communes", "application/json")).data;
    ensure(Array.isArray(rows) && rows.length === 64 &&
      rows.every(row => typeof row.sourceCode === "string" && /^\d{5}$/.test(row.sourceCode) &&
        row.boundaryVersion === version && Number.isInteger(row.publishedSiteCount) && row.publishedSiteCount >= 0) &&
      new Set(rows.map(row => row.sourceCode)).size === 64);
  });

  let items: ReturnType<typeof parseCollectionsPayload>["items"] = [];
  await check("Danh mục và tổng số di tích", async () => {
    const payload = JSON.parse(await text("/api/heritage-collections", "application/json"));
    items = parseCollectionsPayload(payload).items;
    ensure(items.length > 0);
    log("Số di tích trong bộ sưu tập · " + items.length);
  });
  await check("Trang và API chi tiết lịch sử", async () => {
    const item = items.find(row => row.theme === "history");
    ensure(item && /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(item.slug) && item.slug.length <= 240);
    const slug = encodeURIComponent(item.slug);
    const site: Site = JSON.parse(await text("/api/sites/" + slug, "application/json")).data;
    ensure(site.slug === item.slug && site.name === item.name && site.commune.slug === item.commune.slug &&
      Array.isArray(site.milestones) && Array.isArray(site.media));
    // SiteReader loads the actual text client-side after this HTML arrives.
    ensure((await text("/di-tich/" + slug)).includes("Đang tải tư liệu"));
  });

  await check("Quản trị chuyển hướng đến đăng nhập", async () => {
    const res = await read(app, "/admin");
    ensure(res.status === 307 && (res.location === "/admin/login" ||
      res.location === "http://127.0.0.1:43120/admin/login"));
    const html = await text("/admin/login");
    ensure(html.includes('name="username"') && html.includes('name="password"') && html.includes('type="password"'));
  });
  await check("Worker nội bộ", async () => {
    const res = await read(worker, "/");
    ensure(res.status === 200 && res.body.toString() === "Local R2 demo");
  });
  await check("Ảnh bìa từ bộ sưu tập", async () => {
    const cover = items.find(row => row.coverImageUrl)?.coverImageUrl;
    ensure(cover && cover.startsWith(localPublic) && demoKey(cover.slice(localPublic.length)));
    ensure(imageHeader(await read(worker, new URL(cover).pathname, true)));
  });
  log("Tổng hợp · " + passed + "/" + total + " đạt");
  return passed === total ? 0 : 1;
}

if (process.argv[1] && /(?:^|[\\/])demo-smoke\.ts$/i.test(process.argv[1])) {
  void smoke().then(code => { process.exitCode = code; });
}
