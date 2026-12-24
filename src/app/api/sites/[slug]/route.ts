import { publicRead } from "../../../../modules/sites/public-http";
import { siteDetail } from "../../../../modules/sites/public-sites";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return publicRead(slug, 240, db => siteDetail(db, slug, process.env.MEDIA_DELIVERY_ORIGIN));
}
