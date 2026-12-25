import { mediaRequest } from "@/modules/media/http";

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/traditions/[id]/media/[file]">) {
  const params = await ctx.params;
  return mediaRequest(request, params.file, params.id);
}
export const DELETE = PATCH;
