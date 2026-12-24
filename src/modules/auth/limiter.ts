const windowMs = 15 * 60_000;
type Bucket = { failures: number[]; pending: number; until: number };
type Permit = { finish(failed: boolean): void } | { retry: number };
export interface LoginLimiter {
  reserve(ip: string, username: string): Permit;
}

// No trusted proxy chain in development. Never derive an address from request headers.
export function clientBucket() { return "local"; }

export class DevLimiter implements LoginLimiter {
  private buckets = new Map<string, Bucket>();
  constructor(private clock = Date.now, private cap = 4096) {
    if (process.env.NODE_ENV === "production") throw Error("Thiếu bộ giới hạn dùng chung.");
  }

  // No await between checking counters and reserving all three slots.
  reserve(ip: string, username: string): Permit {
    const now = this.clock();
    for (const [key, b] of this.buckets) {
      while (b.failures.length && b.failures[0] <= now - windowMs) b.failures.shift();
      if (!b.pending && !b.failures.length && b.until <= now) this.buckets.delete(key);
    }
    const keys = [JSON.stringify([ip, username]), "ip:" + ip, "user:" + username];
    const missing = keys.filter(k => !this.buckets.has(k)).length;
    if (this.buckets.size + missing > this.cap) return { retry: 60 };
    const [pair, address, account] = keys.map(k => this.buckets.get(k) ??
      { pending: 0, failures: [] as number[], until: 0 });
    let until = account.until;
    for (const [b, limit] of [[pair, 5], [address, 20]] as const) {
      if (b.failures.length + b.pending >= limit) {
        until = Math.max(until, b.failures.length >= limit ? b.failures[0] + windowMs : now + 1000);
      }
    }
    if (until > now) return { retry: Math.ceil((until - now) / 1000) };
    const buckets = [pair, address, account];
    buckets.forEach((b, i) => { b.pending++; this.buckets.set(keys[i], b); });
    let done = false;
    return { finish: failed => {
      if (done) return;
      done = true;
      const at = this.clock();
      for (const b of buckets) {
        b.pending--;
        if (failed) b.failures.push(at);
      }
      if (failed && account.failures.length >= 5) {
        if (account.failures.length > 11) account.failures.shift();
        account.until = at + Math.min(60, 2 ** (account.failures.length - 5)) * 1000;
      }
    }};
  }
}
