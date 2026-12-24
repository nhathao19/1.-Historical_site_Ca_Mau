import { createClient } from "../../../server/persistence/prisma";

const headers = { "Cache-Control": "no-store" };
const shared = globalThis as typeof globalThis & { communeDb?: ReturnType<typeof createClient> };

export async function GET() {
  try {
    const url = process.env.DATABASE_URL;
    if (!url) throw Error("Thiếu cấu hình cơ sở dữ liệu.");
    const db = shared.communeDb ??= createClient(url);
    const rows = await db.commune.findMany({
      where: { isActive: true },
      orderBy: { sourceCode: "asc" },
      select: {
        id: true, sourceCode: true, boundaryVersion: true, slug: true, name: true,
        _count: { select: { sites: { where: { deletedAt: null } } } },
      },
    });
    const data = rows.map(({ _count, ...commune }) => ({
      ...commune, publishedSiteCount: _count.sites,
    }));
    return Response.json({ data }, { headers });
  } catch {
    return Response.json({
      error: { code: "INTERNAL_ERROR", message: "Không thể tải danh sách xã, phường. Vui lòng thử lại sau." },
    }, { status: 500, headers });
  }
}
