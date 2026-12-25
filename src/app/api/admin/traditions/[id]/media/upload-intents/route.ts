import { mediaRequest } from "@/modules/media/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  return mediaRequest(request, undefined, params.id);
}
