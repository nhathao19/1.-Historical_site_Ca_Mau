import { withStorage } from "../media/r2";
import { sameOrigin } from "../auth/http";
import { currentAdmin } from "../auth/runtime";
import { createClient } from "../../server/persistence/prisma";
import { createInput, deleteInput, invalid, patchInput, SiteError, uuid } from "./admin-input";
import { adminDetail, adminList, createSite, deleteSite, patchSite } from "./admin-sites";
import { InvalidPage } from "./public-page";

const headersForAdmin = { "Cache-Control": "private, no-store" };
const shared = globalThis as typeof globalThis & { communeDb?: ReturnType<typeof createClient> };

async function body(request: Request): Promise<unknown> {
  try {
    const raw = await request.text();
    if (!raw && request.method === "DELETE") return {};
    return JSON.parse(raw);
  } catch { invalid("body", "Vui lòng gửi dữ liệu JSON hợp lệ."); }
}

function writeConflict(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  if (error.code === "P2034" || error.code === "P2002") return true;
  if (error.code !== "P2010" || !("meta" in error)) return false;

  // The pg adapter nests SQLSTATE for conflicts raised by SELECT ... FOR UPDATE.
  const meta = error.meta as { code?: string; driverAdapterError?: { cause?: { originalCode?: string } } };
  const state = meta?.driverAdapterError?.cause?.originalCode ?? meta?.code;
  return state === "40001" || state === "40P01";
}

function errorResponse(error: unknown) {
  let problem = new SiteError(500, "INTERNAL_ERROR", "Không thể xử lý yêu cầu. Vui lòng thử lại sau.");
  if (error instanceof SiteError) problem = error;
  else if (error instanceof InvalidPage) {
    problem = new SiteError(400, "VALIDATION_ERROR", "Giới hạn hoặc con trỏ phân trang không hợp lệ.");
  } else if (writeConflict(error)) {
    problem = new SiteError(409, "CONFLICT", "Dữ liệu đang thay đổi. Vui lòng tải lại và thử lại.");
  }
  const { status, code, message, fields } = problem;
  return Response.json({ error: { code, message, fields } }, { status, headers: headersForAdmin });
}

export async function withAdmin(request: Request, handle: (
  db: ReturnType<typeof createClient>, headers: typeof headersForAdmin,
) => Promise<Response>) {
  try {
    if (!await currentAdmin()) throw new SiteError(401, "UNAUTHENTICATED", "Vui lòng đăng nhập để tiếp tục.");
    if (request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request.headers, process.env.APP_ORIGIN)) {
      throw new SiteError(403, "FORBIDDEN", "Yêu cầu không hợp lệ. Vui lòng tải lại trang.");
    }
    const url = process.env.DATABASE_URL;
    if (!url) throw Error();
    const db = shared.communeDb ??= createClient(url);
    return await handle(db, headersForAdmin);
  } catch (error) { return errorResponse(error); }
}

export function adminRequest(request: Request, siteId?: string) {
  return withAdmin(request, async (db, headers) => {
    if (request.method === "GET" || request.method === "HEAD") {
      const data = siteId === undefined
        ? await adminList(db, new URL(request.url).searchParams)
        : await adminDetail(db, uuid(siteId));
      return Response.json(data, { headers });
    }
    if (request.method === "POST" && siteId === undefined) {
      return Response.json(await createSite(db, createInput(await body(request))), { status: 201, headers });
    }
    const id = uuid(siteId);
    if (request.method === "PATCH") {
      return Response.json(await patchSite(db, id, patchInput(await body(request))), { headers });
    }
    if (request.method === "DELETE") {
      deleteInput(await body(request));
      const result = await withStorage(storage => deleteSite(db, id, storage));
      return Response.json(result.body, { status: result.status, headers });
    }
    throw new SiteError(405, "FORBIDDEN", "Phương thức không được hỗ trợ.");
  });
}
