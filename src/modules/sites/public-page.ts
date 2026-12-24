export class InvalidPage extends Error {}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export function nextCursor(slug: string, site: { name: string; id: string }) {
  const tuple = JSON.stringify([slug, site.name, site.id]);
  return Buffer.from(tuple).toString("base64url");
}

export function readPage(slug: string, params: URLSearchParams) {
  const raw = params.get("limit") ?? "20";
  if (params.getAll("limit").length > 1 || !/^(?:[1-9]\d?|100)$/.test(raw)) {
    throw new InvalidPage();
  }
  const limit = Number(raw);
  const cursor = params.get("cursor");
  if (cursor === null) return { limit, after: null };
  if (params.getAll("cursor").length > 1 || !/^[\w-]{1,4096}$/.test(cursor)) {
    throw new InvalidPage();
  }

  let tuple: unknown;
  try {
    tuple = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch { throw new InvalidPage(); }
  if (!Array.isArray(tuple) || tuple.length !== 3 || tuple[0] !== slug) throw new InvalidPage();
  const [, name, id] = tuple;
  if (typeof name !== "string" || !name || [...name].length > 240 ||
      name.includes("\0") || /[\uD800-\uDFFF]/u.test(name) ||
      typeof id !== "string" || !uuid.test(id) || nextCursor(slug, { name, id }) !== cursor) {
    throw new InvalidPage();
  }
  return { limit, after: { name, id } };
}
