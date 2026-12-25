export const EXPLORER_TIMEOUT_MS = 12_000;

export class RequestTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms`);
    this.name = "RequestTimeoutError";
  }
}

export async function withRequestDeadline<T>(
  parentSignal: AbortSignal,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (parentSignal.aborted) {
    throw parentSignal.reason ?? new DOMException("Aborted", "AbortError");
  }

  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  let rejectAbort!: (reason: unknown) => void;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  aborted.catch(() => {});

  const onParentAbort = () => {
    const reason = parentSignal.reason ?? new DOMException("Aborted", "AbortError");
    controller.abort(reason);
    rejectAbort(reason);
  };

  parentSignal.addEventListener("abort", onParentAbort, { once: true });

  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      const err = new RequestTimeoutError(timeoutMs);
      controller.abort(err);
      rejectAbort(err);
    }, timeoutMs);
  }

  try {
    return await Promise.race([run(controller.signal), aborted]);
  } catch (err) {
    if (parentSignal.aborted) {
      throw parentSignal.reason ?? err;
    }
    if (timedOut) {
      throw new RequestTimeoutError(timeoutMs);
    }
    throw err;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    parentSignal.removeEventListener("abort", onParentAbort);
  }
}
