import { expect, test, vi } from "vitest";
import { command, doctor, healthy } from "../../scripts/demo-launcher";

const state = "D:\\Example Folder\\state";
const args = ["--env-file","D:\\Example Folder\\local.env","--storage-state",state];
const marker = "SYNTHETIC_ONLY";
const url = "postgresql://ca_mau_dev:" + marker + "@127.0.0.1:5432/ca_mau_a03_dev";
type IO = NonNullable<Parameters<typeof doctor>[1]>;

function fake() {
  const binding = { binding: "DEMO", bucket_name: "ca-mau-demo", remote: false,
    local_dev: { experimental_s3_credentials: { accessKeyId: "test", secretAccessKey: "test" } } };
  const cfg = { name: "ca-mau-local-only", main: "worker.mjs", workers_dev: false, send_metrics: false,
    dev: { ip: "127.0.0.1", port: 8787 }, r2_buckets: [binding] };
  const io = {
    config: () => cfg, database: vi.fn(() => url), verifyState: vi.fn(), verifyDb: vi.fn<IO["verifyDb"]>().mockResolvedValue(undefined),
    probe: vi.fn<IO["probe"]>().mockResolvedValue("free"),
    launch: vi.fn<IO["launch"]>().mockResolvedValue(undefined), log: vi.fn(),
  } satisfies IO;
  return { io, binding, cfg };
}

test("default, status and dry run never start missing services", async () => {
  for (const flags of [[],["--status"],["--dry-run"]]) {
    const { io } = fake();
    expect(await doctor([...args,...flags],io)).toBe(2);
    expect(io.launch).not.toHaveBeenCalled();
    expect(io.verifyDb).toHaveBeenCalledOnce();
    expect(io.probe).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(io.log.mock.calls)).not.toContain(marker);
  }
});

test("only explicit start launches missing services, R2 first", async () => {
  const { io } = fake();
  expect(await doctor([...args,"--start"],io)).toBe(0);
  expect(io.launch.mock.calls.map(([service]) => service)).toEqual(["r2","app"]);
  const ready = fake().io;
  ready.probe.mockResolvedValue("healthy");
  expect(await doctor([...args,"--start"],ready)).toBe(0);
  expect(ready.launch).not.toHaveBeenCalled();
  const mixed = fake().io;
  mixed.probe.mockResolvedValueOnce("healthy");
  expect(await doctor([...args,"--start"],mixed)).toBe(0);
  expect(mixed.launch.mock.calls.map(([service]) => service)).toEqual(["app"]);
});

test("busy unknown service blocks both launches, including a late port collision", async () => {
  for (const free of [0,1,2]) {
    const { io } = fake();
    for (let i=0; i<free; i++) io.probe.mockResolvedValueOnce("free");
    io.probe.mockResolvedValue("blocked");
    expect(await doctor([...args,"--start"],io)).toBe(1);
    expect(io.launch).not.toHaveBeenCalled();
  }
});

test("reject untrusted locations, mixed modes and duplicates before I/O", async () => {
  const { io } = fake();
  for (const bad of ["state","C:\\a\\..\\b","\\\\host\\share","C:\\bad:stream","C:\\"]) {
    expect(await doctor([...args.slice(0,3),bad,"--start"],io)).toBe(1);
  }
  for (const extra of [["--start","--dry-run"],["--remote"],args]) {
    expect(await doctor([...args,...extra],io)).toBe(1);
  }
  expect(io.database).not.toHaveBeenCalled();
  expect(io.launch).not.toHaveBeenCalled();
});

test("binding, state or database mismatch stops before HTTP", async () => {
  for (const mutate of [
    ({ binding }: ReturnType<typeof fake>) => { binding.remote = true; },
    ({ cfg }: ReturnType<typeof fake>) => { cfg.dev.ip = "0.0.0.0"; },
    ({ binding }: ReturnType<typeof fake>) => { binding.bucket_name = "other"; },
    ({ io }: ReturnType<typeof fake>) => { io.verifyState.mockImplementation(() => { throw Error(marker); }); },
    ({ io }: ReturnType<typeof fake>) => { io.database.mockReturnValue(url.replace("127.0.0.1","localhost")); },
    ({ io }: ReturnType<typeof fake>) => { io.database.mockReturnValue(url + "?host=other"); },
    ({ io }: ReturnType<typeof fake>) => { io.database.mockReturnValue(url.replace("ca_mau_a03_dev","ca_mau_a04_test")); },
    ({ io }: ReturnType<typeof fake>) => { io.database.mockReturnValue(url.replace("ca_mau_dev:","other:")); },
    ({ io }: ReturnType<typeof fake>) => { io.verifyDb.mockRejectedValue(Error(url)); },
  ]) {
    const fixture = fake();
    mutate(fixture);
    const { io } = fixture;
    expect(await doctor([...args,"--start"],io)).toBe(1);
    expect(io.probe).not.toHaveBeenCalled();
    expect(io.launch).not.toHaveBeenCalled();
    expect(JSON.stringify(io.log.mock.calls)).not.toContain(marker);
  }
});

test("startup failure stops the sequence and redacts provider errors", async () => {
  const { io } = fake();
  io.launch.mockRejectedValue(Error(url));
  expect(await doctor([...args,"--start"],io)).toBe(1);
  expect(io.launch).toHaveBeenCalledOnce();
  expect(JSON.stringify(io.log.mock.calls)).not.toContain(marker);
});

test("fixed local child arguments and split credentials", () => {
  const app = command("app",state,url);
  const r2 = command("r2",state,url);
  expect(app.args.slice(-4)).toEqual(["--hostname", "127.0.0.1", "--port", "43120"]);
  expect(r2.args.slice(r2.args.indexOf("--ip"), r2.args.indexOf("--ip") + 4))
    .toEqual(["--ip", "127.0.0.1", "--port", "8787"]);
  expect(app.env).toMatchObject({ NEXT_PUBLIC_LOCAL_R2: "1", APP_ORIGIN: "http://127.0.0.1:43120",
    NODE_ENV: "development", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", DATABASE_URL: url });
  expect(r2.args).toContain("--local");
  expect(r2.args).not.toContain("--remote");
  expect(r2.args[r2.args.indexOf("--persist-to")+1]).toBe(state);
  expect(r2.env.DATABASE_URL).toBeUndefined();
  expect(JSON.stringify([app.args,r2.args])).not.toContain(marker);
});

test("a generic success page is not the local worker or catalog", () => {
  expect(healthy("r2","OK")).toBe(false);
  expect(healthy("r2","Local R2 demo")).toBe(true);
  expect(healthy("app",'{"data":[]}')).toBe(false);
  const data = Array.from({ length: 64 }, (_,i) => ({ sourceCode: String(10000+i),
    boundaryVersion: "ca-mau-2026.10.8-v1", publishedSiteCount: 0 }));
  expect(healthy("app",JSON.stringify({ data }))).toBe(true);
  expect(healthy("app",JSON.stringify({ data: [...data.slice(1), data[1]] }))).toBe(false);
  expect(healthy("app",JSON.stringify({ data: [...data.slice(1), { ...data[0], boundaryVersion: "old" }] }))).toBe(false);
});

test("collections health requires the current public contract and a consistent total", () => {
  const options = { communes: [], ranks: [], themes: [] };
  const item = { slug: "example", name: "Example", commune: { slug: "test" } };
  const check = (value: unknown) => healthy("collections", JSON.stringify(value));
  expect(check({ options, items: [], total: 0 })).toBe(true);
  expect(check({ options, items: [item], total: 1 })).toBe(true);
  expect(check({ options, items: [item], total: 2 })).toBe(false);
  expect(check({ options, items: [null], total: 1 })).toBe(false);
  expect(check({ data: [item] })).toBe(false);
  expect(healthy("collections", "<html>Not found</html>")).toBe(false);
});

test("the new reader is required in addition to the catalog and collections", () => {
  const nav = '<nav id="_chuyen-de" aria-label="Mục lục chuyên đề"></nav>';
  expect(healthy("reader", "<span>Thư viện chuyên đề công khai</span>" + nav)).toBe(true);
  expect(healthy("reader", nav)).toBe(false);
  expect(healthy("reader", "<h1>Chưa thể tải chuyên đề</h1>")).toBe(false);
  expect(healthy("reader", "Thư viện chuyên đề công khai")).toBe(false);
});

test("status reports only the new demo links and leaves both services alone", async () => {
  const { io } = fake();
  io.probe.mockResolvedValue("healthy");
  expect(await doctor(args, io)).toBe(0);
  expect(io.database).toHaveBeenCalledWith(args[1]);
  expect(io.verifyState).toHaveBeenCalledWith(state);
  expect(io.launch).not.toHaveBeenCalled();
  const report = JSON.stringify(io.log.mock.calls);
  expect(report).toContain("http://127.0.0.1:43120/truyen-thong");
  expect(report).not.toContain("43112");
  expect(report).not.toContain(marker);
});

test("start can reuse an existing app and launch only the local worker", async () => {
  const { io } = fake();
  io.probe.mockResolvedValueOnce("free").mockResolvedValueOnce("healthy");
  expect(await doctor([...args, "--start"], io)).toBe(0);
  expect(io.launch.mock.calls.map(([service]) => service)).toEqual(["r2"]);
});
