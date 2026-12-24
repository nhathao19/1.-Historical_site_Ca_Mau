import { createClient } from "../../server/persistence/prisma";
import { DeliveryUnavailable } from "../media/delivery";
import { InvalidPage } from "./public-page";

const headers = { "Cache-Control": "no-store" };
type Db = ReturnType<typeof createClient>;
const shared = globalThis as typeof globalThis & { communeDb?: Db };

// Server-side binding only. No implicit app origin or client-supplied delivery URL.
export const delivery: { origin?: string } = {};

function failure(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}

export async function publicRead(
  slug: string, maxLength: number, read: (db: Db) => Promise<unknown>,
) {
  const missing = () => failure(404, "NOT_FOUND", "Không tìm thấy thông tin yêu cầu.");
  if (!slug || [...slug].length > maxLength || !/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug)) {
    return missing();
  }
  try {
    const url = process.env.DATABASE_URL;
    if (!url) throw Error("Thiếu cấu hình cơ sở dữ liệu.");
    const db = shared.communeDb ??= createClient(url);
    const result = await read(db);
    return result === null ? missing() : Response.json(result, { headers });
  } catch (error) {
    if (error instanceof InvalidPage) {
      return failure(400, "VALIDATION_ERROR", "Giới hạn hoặc con trỏ phân trang không hợp lệ.");
    }
    if (error instanceof DeliveryUnavailable) {
      return failure(503, "STORAGE_UNAVAILABLE", "Tạm thời không thể tải ảnh hoặc video.");
    }
    return failure(500, "INTERNAL_ERROR", "Không thể tải thông tin di tích. Vui lòng thử lại sau.");
  }
}
