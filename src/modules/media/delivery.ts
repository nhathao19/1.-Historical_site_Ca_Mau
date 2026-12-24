// Public constants only. The browser may use just this exact development prefix.
export const localRoot = "http://127.0.0.1:8787/cdn-cgi/local/r2";
export const localBucket = "ca-mau-demo";
export const localPublic = localRoot + "/public/" + localBucket + "/";

export function localMode() {
  const flag = process.env.NEXT_PUBLIC_LOCAL_R2;
  if (!flag) return "off";
  return flag === "1" && process.env.NODE_ENV === "development" ? "local" : "blocked";
}

export function demoKey(key: string) {
  return /^media\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(key);
}

export class DeliveryUnavailable extends Error {}

export function mediaUrl(origin: string | undefined, key: string) {
  const mode = localMode();
  if (mode !== "off") {
    if (mode !== "local" || origin || !demoKey(key)) throw new DeliveryUnavailable();
    return localPublic + key;
  }
  if (!origin) throw new DeliveryUnavailable();
  let base: URL;
  try { base = new URL(origin); } catch { throw new DeliveryUnavailable(); }
  if (base.origin !== origin || base.protocol !== "https:") throw new DeliveryUnavailable();

  const parts = key.split("/");
  if (parts.some(part => !part || part === "." || part === ".." || part.includes("\\")) ||
      /^[a-z][a-z0-9+.-]*:/i.test(key)) throw new DeliveryUnavailable();
  return origin + "/" + parts.map(part => encodeURIComponent(part)).join("/");
}
