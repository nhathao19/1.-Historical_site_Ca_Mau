import type { Commune } from "@/modules/learning/catalog";

export type Area = Pick<Commune, "id" | "name" | "slug">;
export type Row = {
  id: string; slug: string; name: string; communeId: string; commune: Area;
  updatedAt: string; deletedAt: string | null;
};
export type Point = { id: string; title: string; dateLabel: string | null; description: string | null; sortOrder: number };
export type Media = {
  id: string; type: "IMAGE" | "VIDEO"; altText: string | null; displayOrder: number;
  status: "PENDING" | "FAILED" | "READY" | "DELETING"; objectDeletedAt: string | null;
  url: string | null; updatedAt: string;
};
export type Detail = Row & {
  article?: import("@/modules/sites/article").Article | null;
  address: string | null; introduction: string | null; educationalValue: string | null;
  milestones: Point[]; media: Media[];
};
export type Fields = Record<string, string>;

export class Problem extends Error {
  constructor(message: string, readonly status = 0, readonly fields: Fields = {}) { super(message); }
}

export let sessionEnded = false;
export const sites = "/api/admin/sites";
export const media = "/api/admin/media";

export async function api<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal) {
  const response = await fetch(path, {
    method, mode: "same-origin", cache: "no-store", redirect: "error", signal,
    ...(method === "GET" ? {} : {
      headers: { "X-Admin-Request": "1", "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }),
  });
  if (response.status === 401) {
    sessionEnded = true;
    window.location.replace("/admin/login");
    throw new Problem("Phiên đăng nhập đã hết hạn.", 401);
  }
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Problem(error?.message || "Không thể xử lý yêu cầu. Vui lòng thử lại.", response.status, error?.fields);
  }
  return { status: response.status, body: await response.json() as T };
}

export function problem(error: unknown) {
  return error instanceof Problem ? error : new Problem("Mất kết nối. Hãy kiểm tra dữ liệu trước khi thử lại.");
}

export async function detail(id: string, signal?: AbortSignal) {
  return (await api<{ data: Detail }>(sites + "/" + id, "GET", undefined, signal)).body.data;
}

export async function checkVersion(row: Row) {
  const live = await detail(row.id);
  if (live.updatedAt !== row.updatedAt || live.deletedAt !== row.deletedAt) {
    throw new Problem("Di tích đã thay đổi ở phiên khác.", 409);
  }
}

export type DraftPoint = {
  id?: string; key: string; dateLabel: string; title: string; description: string; sortOrder: string;
};

export function pointsPayload(points: DraftPoint[]) {
  const fields: Fields = {};
  const used = new Set<number>();
  const data = points.map(({ id, dateLabel, title, description, sortOrder }, index) => {
    const path = "milestones." + index;
    const order = Number(sortOrder);
    if (!/^\d+$/.test(sortOrder) || order > 2147483647 || used.has(order)) {
      fields[path + ".sortOrder"] = "Nhập số nguyên không âm, không trùng thứ tự mốc khác.";
    }
    if (!title.trim()) fields[path + ".title"] = "Hãy nhập tiêu đề mốc.";
    used.add(order);
    return { ...(id ? { id } : {}), dateLabel: dateLabel.trim() || null, title: title.trim(), description: description.trim() || null, sortOrder: order };
  });
  if (Object.keys(fields).length) throw new Problem("Vui lòng kiểm tra các mốc lịch sử.", 400, fields);
  return data;
}
