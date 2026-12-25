export const SEARCH_PAYLOAD_CAP = 500;

export type SearchItem = {
  name: string;
  slug: string;
  commune: { name: string; slug: string };
};

export type SearchPayload = {
  items: SearchItem[];
  total: number;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isValidSearchItem(value: unknown): value is SearchItem {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const item = value as Record<string, unknown>;
  if (!isNonEmptyString(item.name) || !isNonEmptyString(item.slug)) {
    return false;
  }
  const commune = item.commune;
  if (typeof commune !== "object" || commune === null || Array.isArray(commune)) {
    return false;
  }
  const c = commune as Record<string, unknown>;
  return isNonEmptyString(c.name) && isNonEmptyString(c.slug);
}

export function parseSearchPayload(data: unknown): SearchPayload {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("Dữ liệu tìm kiếm không hợp lệ. Vui lòng thử lại.");
  }
  const record = data as Record<string, unknown>;
  const items = record.items;
  const total = record.total;

  if (!Array.isArray(items) || items.length > SEARCH_PAYLOAD_CAP) {
    throw new Error("Dữ liệu tìm kiếm không hợp lệ. Vui lòng thử lại.");
  }
  if (!Number.isSafeInteger(total) || (total as number) < 0 || total !== items.length) {
    throw new Error("Dữ liệu tìm kiếm không hợp lệ. Vui lòng thử lại.");
  }
  if (!items.every(isValidSearchItem)) {
    throw new Error("Dữ liệu tìm kiếm không hợp lệ. Vui lòng thử lại.");
  }

  return {
    items: items.map(item => ({
      name: item.name,
      slug: item.slug,
      commune: { name: item.commune.name, slug: item.commune.slug },
    })),
    total,
  };
}
