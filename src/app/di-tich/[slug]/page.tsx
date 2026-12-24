import { Shell } from "@/modules/learning/shell";
import { SiteReader } from "@/modules/learning/site-reader";

export const metadata = { title: "Tư liệu di tích | Giáo dục truyền thống Cà Mau" };

export default async function SitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Shell><SiteReader key={slug} slug={slug}/></Shell>;
}
