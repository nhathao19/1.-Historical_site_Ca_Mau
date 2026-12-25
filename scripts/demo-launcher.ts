import { spawn } from "node:child_process";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { get } from "node:http";
import { join, win32 } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type bindingConfig from "../local-r2/wrangler.json";
import { parse } from "dotenv";
import { guard, devName } from "./auth-target";
import { createClient } from "../src/server/persistence/prisma";
import { localUrl } from "./local-db";

type Service = "r2" | "app";
type State = "free" | "healthy" | "blocked";
const services: Service[] = ["r2", "app"];
const appPort = "43120";
const origin = "http://127.0.0.1:" + appPort;
const urls = {
  r2: "http://127.0.0.1:8787/", app: origin + "/api/communes",
  collections: origin + "/api/heritage-collections", reader: origin + "/truyen-thong",
};
// Resolve binaries and bindings in this checkout, never an older demo in the caller's cwd.
const root = join(__dirname, "..");
const configPath = join(root, "local-r2", "wrangler.json");

function absolute(value: string) {
  if (!/^[a-z]:[\\/]/i.test(value) || value.slice(3).split(/[\\/]/).some(p =>
    !p || [...p].some(c => c.charCodeAt(0) < 32) || /[. ]$|[:*?"<>|]/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p))) throw Error();
  return win32.normalize(value);
}

function options(args: string[]) {
  let mode: string | undefined, envFile = "", state = "";
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (!mode && ["--status","--dry-run","--start"].includes(flag)) mode = flag;
    else if (flag === "--env-file" && !envFile) envFile = absolute(args[++i] ?? "");
    else if (flag === "--storage-state" && !state) state = absolute(args[++i] ?? "");
    else throw Error();
  }
  if (!envFile || !state) throw Error();
  return { envFile, state, start: mode === "--start" };
}

function checked(path: string) {
  let current = path.slice(0,3);
  for (const part of path.slice(3).split("\\")) {
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink()) throw Error();
  }
  return lstatSync(path);
}

function verifyState(state: string) {
  if (!checked(state).isDirectory()) throw Error();
  // Inspect entry types only. Do not open any objects or SQLite files.
  let populated = false;
  function inspect(path: string) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw Error();
      if (entry.isDirectory()) inspect(join(path, entry.name));
      else if (!entry.isFile()) throw Error();
      else if ((path === r2 || path.startsWith(r2 + "\\")) && entry.name.endsWith(".sqlite")) populated = true;
    }
  }
  const r2 = join(state, "v3", "r2");
  if (!checked(r2).isDirectory()) throw Error();
  inspect(state);
  if (!populated) throw Error();
}

export function checkBinding(raw: unknown) {
  const cfg = raw as typeof bindingConfig;
  const bucket = cfg.r2_buckets[0];
  if (Object.keys(cfg.dev).some(k => !["ip","port"].includes(k)) ||
      Object.keys(bucket).some(k => !["binding","bucket_name","remote","local_dev"].includes(k))) throw Error();
  if (Object.keys(cfg).some(k => !["name","main","compatibility_date","workers_dev","send_metrics","dev","r2_buckets"].includes(k)) ||
      cfg.name !== "ca-mau-local-only" || cfg.main !== "worker.mjs" || cfg.workers_dev !== false ||
      cfg.send_metrics !== false || cfg.dev.ip !== "127.0.0.1" || cfg.dev.port !== 8787 ||
      !Array.isArray(cfg.r2_buckets) || cfg.r2_buckets.length !== 1 || bucket.remote !== false || bucket.binding !== "DEMO" ||
      bucket.bucket_name !== "ca-mau-demo" || !bucket.local_dev.experimental_s3_credentials) throw Error();
}

export function healthy(service: keyof typeof urls, body: string) {
  if (service === "r2") return body === "Local R2 demo";
  // A legacy server can expose both APIs without the new public reader.
  if (service === "reader") return body.includes("Thư viện chuyên đề công khai") &&
    body.includes('aria-label="Mục lục chuyên đề"') && body.includes('id="_chuyen-de"');
  let payload;
  try { payload = JSON.parse(body); } catch { return false; }
  if (service === "collections") {
    const items: unknown = payload?.items;
    return Array.isArray(items) && payload.total === items.length &&
      Array.isArray(payload.options?.communes) && Array.isArray(payload.options?.ranks) &&
      Array.isArray(payload.options?.themes) && items.every(item =>
        typeof item?.slug === "string" && typeof item.name === "string" && typeof item.commune?.slug === "string");
  }
  const data: unknown = payload?.data;
  return Array.isArray(data) && data.length === 64 &&
    data.every(row => typeof row?.sourceCode === "string" && row.boundaryVersion === "ca-mau-2026.10.8-v1" && /^\d{5}$/.test(row.sourceCode)
      && Number.isInteger(row.publishedSiteCount) && row.publishedSiteCount >= 0) &&
    new Set(data.map(row => row.sourceCode)).size === 64;
}

async function probe(service: Service): Promise<State> {
  const status = await probeEndpoint(service);
  if (service !== "app" || status !== "healthy") return status;
  // The app port already answered. A failed second request must never authorize another spawn.
  if (await probeEndpoint("collections") !== "healthy") return "blocked";
  return await probeEndpoint("reader") === "healthy" ? "healthy" : "blocked";
}

function probeEndpoint(service: keyof typeof urls): Promise<State> {
  return new Promise(resolve => {
    // No redirects, proxy, credentials or response logging.
    const limit = service === "reader" ? 4 * 1024 * 1024 : 256 * 1024;
    const request = get(urls[service], { agent: false, signal: AbortSignal.timeout(10000) }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("error", () => resolve("blocked"));
      res.on("data", chunk => {
        body += chunk;
        if (body.length > limit) { resolve("blocked"); res.destroy(); }
      });
      res.on("end", () => {
        try { resolve(res.statusCode === 200 && healthy(service, body) ? "healthy" : "blocked"); }
        catch { resolve("blocked"); }
      });
    });
    request.on("error", (e: NodeJS.ErrnoException) => resolve(e.code === "ECONNREFUSED" ? "free" : "blocked"));
  });
}

export function command(service: Service, state: string, database: string) {
  const env: NodeJS.ProcessEnv = { NODE_ENV: "development", npm_config_offline: "true", NO_UPDATE_NOTIFIER: "1" };
  for (const key of ["SystemRoot","WINDIR","PATH","TEMP","TMP","USERPROFILE","APPDATA","LOCALAPPDATA","ComSpec","PATHEXT"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  Object.assign(env, { NEXT_TELEMETRY_DISABLED: "1", WRANGLER_SEND_METRICS: "false",
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false", R2_ACCOUNT_ID: "", R2_BUCKET: "", R2_ACCESS_KEY_ID: "",
    R2_SECRET_ACCESS_KEY: "", MEDIA_DELIVERY_ORIGIN: "", CI: "true" });
  if (service === "app") Object.assign(env, { DATABASE_URL: database, NEXT_PUBLIC_LOCAL_R2: "1",
    APP_ORIGIN: origin, MEDIA_IMAGE_MAX_BYTES: "10485760", MEDIA_VIDEO_MAX_BYTES: "52428800" });
  const args = service === "app"
    ? [join(root,"node_modules/next/dist/bin/next"), "dev","--hostname","127.0.0.1","--port",appPort]
    : [join(root,"node_modules/wrangler/bin/wrangler.js"), "dev","--config",configPath,"--local",
      "--ip","127.0.0.1","--port","8787","--inspector-port","0","--persist-to",state,
      "--log-level","none","--show-interactive-dev-session=false"];
  return { env, args };
}

async function launch(service: Service, state: string, database: string) {
  const { env, args } = command(service, state, database);
  const child = spawn(process.execPath, args, { cwd: root, env, detached: true, shell: false,
    windowsHide: true, stdio: "ignore" });
  await new Promise<void>((resolve,reject) => {
    child.once("error", reject);
    child.once("spawn", resolve);
  });
  child.unref();
  console.log(service, "PID", child.pid);
  const deadline = Date.now() + 60000;
  do {
    if (child.exitCode !== null || child.signalCode) throw Error();
    if (await probe(service) === "healthy") return;
    await delay(800);
  } while (Date.now() < deadline);
  throw Error();
}

const runtime = {
  config: (): unknown => JSON.parse(readFileSync(configPath,"utf8")),
  database: (file: string) => {
    if (!checked(file).isFile()) throw Error();
    return parse(readFileSync(file)).DATABASE_URL ?? "";
  },
  verifyState,
  async verifyDb(url: string) {
    // Keep the preflight read-only without changing the application's own connection.
    const readOnly = new URL(url);
    readOnly.searchParams.set("options", "-c default_transaction_read_only=on");
    const db = createClient(readOnly.href);
    try {
      await guard(db,devName);
      if (await db.commune.count({ where: { isActive: true } }) !== 64) throw Error();
    } finally { await db.$disconnect(); }
  },
  probe, launch, log: (line: string) => console.log(line),
};

export async function doctor(args: string[], io: typeof runtime = runtime) {
  let stage = "tham số --env-file và --storage-state";
  try {
    const opts = options(args);
    stage = "cấu hình R2 local";
    checkBinding(io.config());
    stage = "thư mục trạng thái R2 hiện có";
    io.verifyState(opts.state);
    stage = "tệp cấu hình và PostgreSQL demo";
    const raw = io.database(opts.envFile);
    if (!/^postgres(?:ql)?:\/\/ca_mau_dev:[^@/?#\\\s]+@127\.0\.0\.1:5432\/ca_mau_a03_dev$/.test(raw)) throw Error();
    const database = localUrl(raw);
    await io.verifyDb(database);
    io.log("PostgreSQL demo · 64 địa bàn hoạt động");
    const missing: Service[] = [];
    for (const service of services) {
      stage = "cổng bận hoặc phản hồi không hợp lệ tại " + urls[service];
      const status = await io.probe(service);
      if (status === "blocked") throw Error();
      if (status === "free") missing.push(service);
      io.log(urls[service] + (status === "free" ? " · chưa chạy" : " · sẵn sàng"));
    }
    if (opts.start) for (const service of missing) {
      stage = "khởi động " + service + " hoặc chờ phản hồi tại " + urls[service];
      const status = await io.probe(service);
      if (status === "blocked") throw Error();
      if (status === "free") {
        checkBinding(io.config());
        io.verifyState(opts.state);
        await io.launch(service,opts.state,database);
      }
    }
    if (!opts.start && missing.length) return 2;
    io.log(origin + "/ · " + origin + "/admin · " + origin + "/truyen-thong · " + origin + "/bo-suu-tap");
    return 0;
  } catch {
    io.log("Dừng khi kiểm tra " + stage + ". Không tự dừng tiến trình. Kiểm tra lại bằng --status.");
    return 1;
  }
}

if (process.argv[1] && /(?:^|[\\/])demo-launcher\.ts$/i.test(process.argv[1])) {
  void doctor(process.argv.slice(2)).then(code => { process.exitCode = code; });
}
