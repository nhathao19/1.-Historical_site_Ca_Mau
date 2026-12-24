import { NextResponse, type NextRequest } from "next/server";
import { canonical, checkPassword, HashBusy, loginPassword } from "./password";
import { clientBucket, type LoginLimiter } from "./limiter";
import { digest, type Store } from "./store";

const headers = { "Cache-Control": "private, no-store" };
const limit = 4096;
function error(status: number, code: string, message: string, retry?: number) {
  const response = NextResponse.json({ error: { code, message } }, { status, headers });
  if (retry) response.headers.set("Retry-After", String(retry));
  return response;
}
const unavailable = () => error(503, "INTERNAL_ERROR", "Tạm thời không thể xác thực. Vui lòng thử lại sau.");
const invalid = () => error(401, "INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu không đúng.");
const forbidden = () => error(403, "FORBIDDEN", "Yêu cầu không hợp lệ. Vui lòng tải lại trang.");
const malformed = () => error(400, "VALIDATION_ERROR", "Vui lòng kiểm tra thông tin đã nhập.");
const busy = (retry: number) => error(429, "RATE_LIMITED", "Quá nhiều lần thử đăng nhập.", retry);

export function sameOrigin(h: Headers, configured?: string) {
  if (!configured || h.get("x-admin-request") !== "1" ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(h.get("content-type") ?? "")) return false;
  try {
    const base = new URL(configured);
    if (!["https:", "http:"].includes(base.protocol) || configured !== base.origin) return false;
    const origin = h.get("origin");
    if (origin !== null) return origin === configured;
    const ref = h.get("referer");
    if (!ref || !/^https?:\/\/[^/\\?#\s]+(?:[/?]|$)/.test(ref) ||
        /[\s\\#]|%(?![a-f\d]{2})/i.test(ref)) return false;
    const url = new URL(ref);
    return !url.username && !url.password && url.origin === configured &&
      (ref === configured || ref.startsWith(configured + "/") || ref.startsWith(configured + "?"));
  } catch { return false; }
}

async function payload(req: Request): Promise<Record<string, unknown> | null> {
  const length = req.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || +length > limit)) return null;
  if (req.bodyUsed || req.body?.locked) return null;
  const reader = req.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(limit);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > limit) { await reader.cancel(); return null; }
      bytes.set(value, offset);
      offset += value.length;
    }
    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

export function cookieName(production: boolean) {
  return production ? "__Host-cm-admin" : "cm-admin";
}
function setCookie(response: NextResponse, production: boolean, value = "", expires = new Date(0)) {
  response.cookies.set(cookieName(production), value, {
    httpOnly: true, sameSite: "lax", secure: production, path: "/", expires,
    ...(!value && { maxAge: 0 }),
  });
  return response;
}

function tokenKey(value?: string) {
  if (!value || !/^[\w-]{43}$/.test(value) ||
      Buffer.from(value, "base64url").toString("base64url") !== value) return null;
  return digest(value);
}

export async function authorize(store: () => Store, value?: string) {
  const key = tokenKey(value);
  return key ? store().read(key) : null;
}

export function handlers(store: () => Store, limiter: LoginLimiter | null, production: boolean, origin?: string) {
  const cookie = (req: NextRequest) => req.cookies.get(cookieName(production))?.value;
  return {
    async login(req: NextRequest) {
      if (!sameOrigin(req.headers, origin)) return forbidden();
      if (!limiter) return unavailable();
      const body = await payload(req);
      const username = canonical(body?.username);
      const password = body?.password;
      if (!username || !loginPassword(password) || Object.keys(body ?? {}).length !== 2) return malformed();
      const slot = limiter.reserve(clientBucket(), username);
      if ("retry" in slot) return busy(slot.retry);
      let failed = false;
      try {
        const db = store();
        const row = await db.credentials();
        const matched = row?.username === username ? row : null;
        if (!await checkPassword(matched?.passwordHash, password) || !matched) {
          failed = true;
          return invalid();
        }
        const issued = await db.issue(matched);
        if (!issued) { failed = true; return invalid(); }
        const { data, token } = issued;
        return setCookie(NextResponse.json({ data }, { headers }), production, token, data.expiresAt);
      } catch (e) { return e instanceof HashBusy ? busy(1) : unavailable(); }
      finally { slot.finish(failed); }
    },

    async session(req: NextRequest) {
      try {
        const data = await authorize(store, cookie(req));
        return data ? NextResponse.json({ data }, { headers }) :
          error(401, "UNAUTHENTICATED", "Vui lòng đăng nhập để tiếp tục.");
      } catch { return unavailable(); }
    },

    async logout(req: NextRequest) {
      if (!sameOrigin(req.headers, origin)) return forbidden();
      if (req.body && !await payload(req)) return malformed();
      try {
        const key = tokenKey(cookie(req));
        if (key) await store().revoke(key);
        return setCookie(new NextResponse(null, { status: 204, headers }), production);
      } catch { return unavailable(); }
    },
  };
}
