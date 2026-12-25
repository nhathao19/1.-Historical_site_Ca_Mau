import { mediaRequest } from "@/modules/media/http";

export async function POST(request: Request, ctx: RouteContext<"/api/admin/traditions/[id]/media/upload-intents">) {
  const params = await ctx.params;
  return mediaRequest(request, undefined, params.id);
}
