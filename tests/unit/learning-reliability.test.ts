import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  catalog,
  Mismatch,
  Missing,
  read,
  version,
  type Boundaries,
  type Commune,
} from "../../src/modules/learning/catalog";
import {
  EXPLORER_TIMEOUT_MS,
  RequestTimeoutError,
  withRequestDeadline,
} from "../../src/modules/learning/request-deadline";

function snapshot(): { geo: Boundaries; rows: Commune[] } {
  const geo: Boundaries = JSON.parse(readFileSync("public/geo/" + version + ".geojson", "utf8"));
  const rows: Commune[] = geo.features.map(({ properties }) => ({
    sourceCode: properties.code,
    id: properties.code,
    name: properties.name,
    slug: "slug-" + properties.code,
    publishedSiteCount: 0,
    boundaryVersion: version,
  }));
  return { geo, rows };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function neverResolvingPromise<T>() {
  return new Promise<T>(() => {});
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("catalog succeeds before deadline and cleans up timer and abort listener", async () => {
  const { geo, rows } = snapshot();
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/geo/manifest.json") {
      return jsonResponse({ normalizedFile: version + ".geojson", boundaryVersion: version });
    }
    if (url === "/api/communes") {
      return jsonResponse({ data: rows });
    }
    if (url === "/geo/" + version + ".geojson") {
      return jsonResponse(geo);
    }
    throw new Error("Unexpected URL: " + url);
  });
  vi.stubGlobal("fetch", fetchMock);

  const parent = new AbortController();
  const removeSpy = vi.spyOn(parent.signal, "removeEventListener");

  const result = await withRequestDeadline(parent.signal, EXPLORER_TIMEOUT_MS, signal => catalog(signal));

  expect(result.rows).toHaveLength(64);
  expect(vi.getTimerCount()).toBe(0);
  expect(removeSpy).toHaveBeenCalledWith("abort", expect.any(Function));
});

test("deadline rejects when fetch hangs and ignores signal", async () => {
  const fetchMock = vi.fn(() => neverResolvingPromise<Response>());
  vi.stubGlobal("fetch", fetchMock);

  const parent = new AbortController();
  let seenSignal: AbortSignal | undefined;
  const pending = withRequestDeadline(parent.signal, EXPLORER_TIMEOUT_MS, signal => {
    seenSignal = signal;
    return read("/api/communes", signal);
  });

  const assertion = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError);
  await vi.advanceTimersByTimeAsync(EXPLORER_TIMEOUT_MS);
  await assertion;

  expect(seenSignal?.aborted).toBe(true);
  expect(parent.signal.aborted).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

test("deadline rejects when response body json() hangs", async () => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: () => neverResolvingPromise<unknown>(),
  } as Response));
  vi.stubGlobal("fetch", fetchMock);

  const parent = new AbortController();
  const pending = withRequestDeadline(parent.signal, EXPLORER_TIMEOUT_MS, signal =>
    read("/api/communes/xa-test/sites?limit=20", signal),
  );

  const assertion = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError);
  await vi.advanceTimersByTimeAsync(EXPLORER_TIMEOUT_MS);
  await assertion;

  expect(vi.getTimerCount()).toBe(0);
});

test("catalog uses a single total deadline across manifest, communes, and geojson", async () => {
  const { rows } = snapshot();
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/geo/manifest.json") {
      await new Promise(resolve => setTimeout(resolve, 6_000));
      return jsonResponse({ normalizedFile: version + ".geojson", boundaryVersion: version });
    }
    if (url === "/api/communes") {
      await new Promise(resolve => setTimeout(resolve, 6_000));
      return jsonResponse({ data: rows });
    }
    if (url === "/geo/" + version + ".geojson") {
      return neverResolvingPromise<Response>();
    }
    throw new Error("Unexpected URL: " + url);
  });
  vi.stubGlobal("fetch", fetchMock);

  const parent = new AbortController();
  const pending = withRequestDeadline(parent.signal, EXPLORER_TIMEOUT_MS, signal => catalog(signal));
  const assertion = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError);

  await vi.advanceTimersByTimeAsync(6_000);
  await vi.advanceTimersByTimeAsync(6_000);
  await assertion;

  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
});

test("parent abort cancels in-flight request without timeout error and cleans up", async () => {
  let innerSignal: AbortSignal | undefined;
  const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    innerSignal = init?.signal ?? undefined;
    return neverResolvingPromise<Response>();
  });
  vi.stubGlobal("fetch", fetchMock);

  const parent = new AbortController();
  const removeSpy = vi.spyOn(parent.signal, "removeEventListener");
  const reason = new Error("unmounted");

  const pending = withRequestDeadline(parent.signal, EXPLORER_TIMEOUT_MS, signal =>
    read("/api/communes", signal),
  );
  const assertion = expect(pending).rejects.toBe(reason);

  parent.abort(reason);
  await assertion;

  expect(innerSignal?.aborted).toBe(true);
  expect(innerSignal?.reason).toBe(reason);
  expect(vi.getTimerCount()).toBe(0);
  expect(removeSpy).toHaveBeenCalledWith("abort", expect.any(Function));
});

test("already-aborted parent signal rejects immediately without calling fetch", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  const parent = new AbortController();
  const reason = new Error("already-aborted");
  parent.abort(reason);

  await expect(
    withRequestDeadline(parent.signal, EXPLORER_TIMEOUT_MS, signal => read("/api/communes", signal)),
  ).rejects.toBe(reason);

  expect(fetchMock).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

test("retry after deadline starts a fresh request and succeeds", async () => {
  const fetchMock = vi.fn()
    .mockImplementationOnce(() => neverResolvingPromise<Response>())
    .mockImplementationOnce(async () => jsonResponse({ items: [{ id: "s1" }], nextCursor: null }));
  vi.stubGlobal("fetch", fetchMock);

  const firstController = new AbortController();
  const first = withRequestDeadline(firstController.signal, EXPLORER_TIMEOUT_MS, signal =>
    read("/api/communes/xa-test/sites?limit=20&cursor=c1", signal),
  );
  const firstAssertion = expect(first).rejects.toBeInstanceOf(RequestTimeoutError);
  await vi.advanceTimersByTimeAsync(EXPLORER_TIMEOUT_MS);
  await firstAssertion;

  const secondController = new AbortController();
  const second = await withRequestDeadline(secondController.signal, EXPLORER_TIMEOUT_MS, signal =>
    read<{ items: { id: string }[]; nextCursor: string | null }>(
      "/api/communes/xa-test/sites?limit=20&cursor=c1",
      signal,
    ),
  );

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(second.items).toEqual([{ id: "s1" }]);
  expect(second.nextCursor).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

test("preserves Mismatch and Missing errors before deadline", async () => {
  const { rows } = snapshot();
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/geo/manifest.json") {
      return jsonResponse({ normalizedFile: "bad.geojson", boundaryVersion: "v0" });
    }
    if (url === "/api/communes") {
      return jsonResponse({ data: rows });
    }
    if (url === "/missing") {
      return jsonResponse({}, 404);
    }
    throw new Error("Unexpected URL: " + url);
  });
  vi.stubGlobal("fetch", fetchMock);

  const controller = new AbortController();
  await expect(
    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, signal => catalog(signal)),
  ).rejects.toBeInstanceOf(Mismatch);

  await expect(
    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, signal => read("/missing", signal)),
  ).rejects.toBeInstanceOf(Missing);
});
