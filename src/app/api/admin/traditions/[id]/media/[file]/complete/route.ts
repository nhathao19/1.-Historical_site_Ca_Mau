import { mediaRequest } from "@/modules/media/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string; file: string }> }) {
  const params = await ctx.params;
  return mediaRequest(request, params.file, params.id);
}
