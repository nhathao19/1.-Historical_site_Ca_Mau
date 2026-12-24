export class DeliveryUnavailable extends Error {}

export function mediaUrl(origin: string | undefined, key: string) {
  if (!origin) throw new DeliveryUnavailable();
  let base: URL;
  try { base = new URL(origin); } catch { throw new DeliveryUnavailable(); }
  if (base.origin !== origin || base.protocol !== "https:") throw new DeliveryUnavailable();

  const parts = key.split("/");
  if (parts.some(part => !part || part === "." || part === ".." || part.includes("\\")) ||
      /^[a-z][a-z0-9+.-]*:/i.test(key)) throw new DeliveryUnavailable();
  return origin + "/" + parts.map(part => encodeURIComponent(part)).join("/");
}
