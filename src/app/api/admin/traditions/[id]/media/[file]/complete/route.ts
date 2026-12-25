import { mediaRequest } from "@/modules/media/http";

export async function POST(request: Request, ctx: RouteContext<"/api/admin/traditions/[id]/media/[file]/complete">) {
  const params = await ctx.params;
  return mediaRequest(request, params.file, params.id);
}
