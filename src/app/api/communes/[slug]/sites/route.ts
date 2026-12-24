import { publicRead } from "../../../../../modules/sites/public-http";
import { listSites } from "../../../../../modules/sites/public-sites";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const query = new URL(request.url).searchParams;
  return publicRead(slug, 220, db => listSites(db, slug, query, process.env.MEDIA_DELIVERY_ORIGIN));
}
