import { invalid, object, text, uuid } from "../sites/admin-input";
import { safeSource } from "../sites/article";

export type HistoricalProfileRole = "COMMAND" | "POLITICAL";
export type HistoricalProfileVerification = "verified" | "provisional";

export type HistoricalProfile = {
  id: string;
  role: HistoricalProfileRole;
  title: string;
  name: string;
  period: string;
  verification: HistoricalProfileVerification;
  note: string;
  source: string;
  sortOrder: number;
  mediaId: string | null;
};

export const maxHistoricalProfiles = 60;
const roles = new Set<HistoricalProfileRole>(["COMMAND", "POLITICAL"]);
const verifications = new Set<HistoricalProfileVerification>(["verified", "provisional"]);
const fields = ["id", "role", "title", "name", "period", "verification", "note", "source", "sortOrder", "mediaId"];

export function historicalProfilesInput(raw: unknown): HistoricalProfile[] {
  if (!Array.isArray(raw)) invalid("historicalProfiles", "Danh sách hồ sơ lịch sử phải là mảng.");
  if (raw.length > maxHistoricalProfiles) {
    invalid("historicalProfiles", "Tối đa " + maxHistoricalProfiles + " hồ sơ lịch sử.");
  }
  const ids = new Set<string>();
  const orders: Record<HistoricalProfileRole, Set<number>> = {
    COMMAND: new Set<number>(),
    POLITICAL: new Set<number>(),
  };

  const items = raw.map((entry, i): HistoricalProfile => {
    const path = "historicalProfiles." + i;
    const row = object(entry, fields, path);
    const id = uuid(row.id, path + ".id");
    if (ids.has(id)) invalid(path + ".id", "Mã hồ sơ bị trùng.");
    ids.add(id);

    const role = row.role;
    if (typeof role !== "string" || !roles.has(role as HistoricalProfileRole)) {
      invalid(path + ".role", "Vai trò lịch sử chỉ nhận COMMAND hoặc POLITICAL.");
    }
    const typedRole = role as HistoricalProfileRole;

    const order = row.sortOrder;
    if (typeof order !== "number" || !Number.isInteger(order) || order < 0 || order > 2147483647) {
      invalid(path + ".sortOrder", "Thứ tự phải là số nguyên không âm.");
    }
    if (orders[typedRole].has(order)) {
      invalid(path + ".sortOrder", "Thứ tự bị trùng trong cùng nhóm chức vụ.");
    }
    orders[typedRole].add(order);

    const title = text(row.title, path + ".title", 120);
    const name = text(row.name, path + ".name", 160);
    const period = text(row.period, path + ".period", 100);
    if (!title || !name || !period) {
      invalid(path, "Cần nhãn chức vụ, tên hiển thị và khoảng thời gian (hoặc ghi chưa rõ).");
    }

    const verification = row.verification;
    if (typeof verification !== "string" || !verifications.has(verification as HistoricalProfileVerification)) {
      invalid(path + ".verification", "Trạng thái xác minh chỉ nhận verified hoặc provisional.");
    }

    const note = row.note == null ? "" : text(row.note, path + ".note", 500);
    const source = text(row.source, path + ".source", 2048);
    if (!safeSource(source)) {
      invalid(path + ".source", "Nguồn tham khảo phải là liên kết HTTPS hợp lệ.");
    }

    const mediaId = row.mediaId == null || row.mediaId === "" ? null : uuid(row.mediaId, path + ".mediaId");

    return {
      id,
      role: typedRole,
      title,
      name,
      period,
      verification: verification as HistoricalProfileVerification,
      note,
      source,
      sortOrder: order,
      mediaId,
    };
  });

  return items.sort((a, b) => {
    if (a.role !== b.role) return a.role === "COMMAND" ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
}

type ReadyCandidate = { id: string; type?: string; mediaType?: string; status?: string; url?: string | null };

export function visibleProfiles(raw: unknown, media: ReadyCandidate[] = []): HistoricalProfile[] {
  if (!Array.isArray(raw)) return [];
  let parsed: HistoricalProfile[];
  try {
    parsed = historicalProfilesInput(raw);
  } catch {
    return [];
  }
  const readyImages = new Set(
    media
      .filter(m => (m.status === undefined || m.status === "READY") &&
        (m.type === "IMAGE" || m.mediaType === "IMAGE") &&
        (m.url === undefined || !!m.url))
      .map(m => m.id),
  );
  return parsed.map(item => ({
    ...item,
    mediaId: item.mediaId && readyImages.has(item.mediaId) ? item.mediaId : null,
  }));
}
