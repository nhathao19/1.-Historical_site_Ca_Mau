import { safeSource, type Article } from "./article";
import { createHash } from "node:crypto";
import { readPage } from "./public-page";

export class SiteError extends Error {
  constructor(
    readonly status: number, readonly code: string, message: string,
    readonly fields?: Record<string, string>,
  ) { super(message); }
}

export function invalid(field: string, message: string): never {
  throw new SiteError(400, "VALIDATION_ERROR", "Vui lòng kiểm tra thông tin đã nhập.", { [field]: message });
}

export function uuid(value: unknown, field = "id") {
  if (typeof value !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value)) {
    invalid(field, "Mã định danh không hợp lệ.");
  }
  return value.toLowerCase();
}

export function object(raw: unknown, fields: string[], path: string): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) ||
      Object.keys(raw).some(key => !fields.includes(key))) {
    invalid(path, "Dữ liệu không hợp lệ hoặc có trường không được phép.");
  }
  return raw as Record<string, unknown>;
}

export function text(raw: unknown, field: string, max?: number) {
  if (typeof raw !== "string" || raw.includes("\0") || /[\uD800-\uDFFF]/u.test(raw)) {
    invalid(field, "Giá trị văn bản không hợp lệ.");
  }
  const value = raw.trim();
  if (max && [...value].length > max) invalid(field, "Tối đa " + max + " ký tự.");
  return value;
}

function required(raw: unknown, field: string) {
  if (raw == null) invalid(field, "Vui lòng nhập tên hoặc tiêu đề.");
  return text(raw, field, 240) || invalid(field, "Không được để trống.");
}

function optional(raw: unknown, field: string, max?: number) {
  return raw == null ? null : text(raw, field, max);
}

function milestones(raw: unknown) {
  if (!Array.isArray(raw)) invalid("milestones", "Vui lòng gửi danh sách mốc lịch sử.");
  const orders = new Set<number>();
  return raw.map((entry, i) => {
    const path = "milestones." + i;
    const row = object(entry, ["id", "dateLabel", "title", "description", "sortOrder"], path);
    const order = row.sortOrder;
    if (typeof order !== "number" || !Number.isInteger(order) || order < 0 ||
        order > 2147483647 || orders.has(order)) {
      invalid(path + ".sortOrder", "Thứ tự phải là số nguyên không âm và không trùng nhau.");
    }
    orders.add(order);
    return {
      ...(row.id === undefined ? {} : { id: uuid(row.id, path + ".id") }),
      sortOrder: order, title: required(row.title, path + ".title"),
      dateLabel: optional(row.dateLabel, path + ".dateLabel", 80),
      description: optional(row.description, path + ".description"),
    };
  });
}

function normalizedSlug(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d")
    .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

export function slugCandidate(base: string, index: number) {
  const suffix = index === 1 ? "" : "-" + index;
  return [...base].slice(0, 240 - suffix.length).join("").replace(/-$/, "") + suffix;
}

const content = ["introduction", "address", "educationalValue"] as const;
const allowed = ["article", "name", "communeId", "milestones", ...content];

function changes(row: Record<string, unknown>) {
  const fields: Partial<Record<typeof content[number], string | null>> = {};
  for (const key of content) if (Object.hasOwn(row, key)) fields[key] = optional(row[key], key);
  return {
    article: row.article === undefined ? undefined : articleInput(row.article),
    fields,
    milestones: Object.hasOwn(row, "milestones") ? milestones(row.milestones) : undefined,
  };
}

export function createInput(raw: unknown) {
  const row = object(raw, [...allowed, "slug"], "body");
  const name = required(row.name, "name");
  const communeId = uuid(row.communeId, "communeId");
  const explicit = row.slug == null ? "" : text(row.slug, "slug", 240);
  const slug = normalizedSlug(explicit || name);
  if (explicit && (!slug || [...slug].length > 240)) invalid("slug", "Đường dẫn không hợp lệ.");
  return { name, communeId, base: slug || "di-tich", explicit: !!explicit, ...changes(row) };
}

export function patchInput(raw: unknown) {
  const row = object(raw, allowed, "body");
  if (!Object.keys(row).length) invalid("body", "Vui lòng nhập thông tin cần cập nhật.");
  return {
    name: Object.hasOwn(row, "name") ? required(row.name, "name") : undefined,
    communeId: Object.hasOwn(row, "communeId") ? uuid(row.communeId, "communeId") : undefined,
    ...changes(row),
  };
}

export function deleteInput(raw: unknown) {
  object(raw, [], "body");
}

export function adminFilters(params: URLSearchParams) {
  const filters = ["query", "communeId", "includeDeleted", "limit", "cursor"];
  for (const key of params.keys()) {
    if (!filters.includes(key) || params.getAll(key).length !== 1) invalid("query", "Bộ lọc không hợp lệ.");
  }
  const query = text(params.get("query") ?? "", "query", 240);
  const communeId = params.has("communeId") ? uuid(params.get("communeId"), "communeId") : undefined;
  const flag = params.get("includeDeleted") ?? "false";
  if (flag !== "true" && flag !== "false") invalid("includeDeleted", "Chỉ nhận true hoặc false.");
  const includeDeleted = flag === "true";
  const scope = "admin:" + createHash("sha256").update(JSON.stringify([query, communeId, includeDeleted])).digest("hex");
  return { query, communeId, includeDeleted, scope, ...readPage(scope, params) };
}

export function articleInput(raw: unknown): Article {
  const { sections, placements } = object(raw, ["sections", "placements"], "article");
  if (!Array.isArray(sections) || !Array.isArray(placements)) invalid("article", "Bố cục không hợp lệ.");
  const ids = new Set<string>();
  const used = new Set<string>();
  let hero = false;
  return {
    sections: sections.map(value => {
      const row = object(value, ["id", "heading", "body"], "article");
      const id = uuid(row.id, "article");
      const heading = text(row.heading, "article", 240);
      const body = text(row.body, "article");
      if (ids.has(id) || !body) invalid("article", "Mỗi phần cần nội dung và mã riêng.");
      ids.add(id);
      return { id, heading, body };
    }),
    placements: placements.map(value => {
      const row = object(value, ["mediaId", "target", "caption", "credit", "source"], "article");
      const mediaId = uuid(row.mediaId, "article");
      const target = text(row.target, "article", 50);
      const source = optional(row.source, "article", 2048) ?? "";
      if (source && !safeSource(source)) invalid("article", "Nguồn tư liệu cần URL HTTPS hợp lệ.");
      if (used.has(mediaId) || (hero && target === "hero")) invalid("article", "Trùng tư liệu hoặc ảnh đầu bài.");
      used.add(mediaId);
      if (target === "hero") hero = true;
      return { mediaId, target, source, caption: optional(row.caption, "article", 1000) ?? "",
        credit: optional(row.credit, "article", 500) ?? "" };
    }),
  };
}
