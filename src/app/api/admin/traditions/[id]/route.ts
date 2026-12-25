import { requestEdition } from "@/modules/traditions/http";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return requestEdition(request, (await ctx.params).id);
}
export const PATCH = GET;
export const DELETE = GET;
