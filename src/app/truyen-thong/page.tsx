import Link from "next/link";
import { Shell, Icon } from "@/modules/learning/shell";
import { Photo } from "@/modules/learning/photo";
import { safeMedia } from "@/modules/learning/catalog";
import { Story } from "@/modules/learning/story";
import { HistoricalProfilesSection } from "@/modules/learning/historical-profiles";
import { originals } from "@/modules/traditions/content";
import { publicReadings } from "@/modules/traditions/service";
import { createClient } from "@/server/persistence/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Truyền thống lực lượng vũ trang tỉnh Cà Mau" };

const shared = globalThis as typeof globalThis & { communeDb?: ReturnType<typeof createClient> };

const sourceNames = new Map(originals.flatMap(o => o.sources).map((url,i) => [url, [
  "Báo Cà Mau · 23/8/2026", "Cổng Thông tin điện tử Chính phủ · 24/6/2025",
  "Thông tấn xã Việt Nam · 24/01/2022", "Báo Quân đội nhân dân · 30/09/2026",
][i]]));

export default async function Tradition() {
  const url = process.env.DATABASE_URL;
  const all = await publicReadings(url, value => shared.communeDb ??= createClient(value));
  if (!all) return <Shell tradition>
    <div className="notice panel" role="alert">
      <h1>Chưa thể tải chuyên đề</h1>
      <p>Vui lòng thử lại sau ít phút.</p>
      <Link className="textBtn" href="/">Về trang chủ</Link>
    </div>
  </Shell>;
  const live = all.filter(a => !a.removed);
  return <Shell tradition>
    {live.length > 0 && <div className="readingLibrary">
      <div className="libraryIntro">
        <p className="heroEyebrow">Bảo tàng số Cà Mau</p>
        <p className="libraryTitle">Thư viện <em>truyền thống</em></p>
      </div>
      <nav className="editionIndex" aria-label="Mục lục chuyên đề">
        {live.map((a, index) => {
          const cover = a.article.placements.find(p => p.target === "hero");
          const image = cover && a.media.find(m => m.id === cover.mediaId && m.type === "IMAGE");
          const src = image && safeMedia(image.url);
          return <a key={a.slug} href={"#" + a.slug}>
            <span className="editionArt" aria-hidden="true">
              {src ? <Photo url={src} alt=""/> : <Icon name="book"/>}
            </span>
            <span className="editionText">
              <span aria-hidden="true">Chuyên đề {String(index+1).padStart(2,"0")}</span>
              {a.title}
            </span>
            <Icon name="next"/>
          </a>;
        })}
      </nav>
    </div>}
    {all.map(a => {
      if (a.removed) return ["llvt-ca-mau","trung-doan-896"].includes(a.slug) ?
        <p className="retired" key={a.slug} id={a.slug}>Chuyên đề này đã ngừng đăng.</p> : null;
      const i = live.indexOf(a);
      const Title = i ? "h2" : "h1";
      const next = live[i+1];
      return <article className="article story tradition" key={a.slug} id={a.slug}>
        <Story {...a} tradition heading={<div>
          <div className="folio">Truyền thống Cà Mau · {String(i+1).padStart(2, "0")}</div>
          <Title>{a.title.replace(/Cà Mau$/, "Cà\u00a0Mau")}</Title>
        </div>}>
          {a.slug === "trung-doan-896" && <Link className="readNext" href="/di-tich/tuong-bia-tri-an-tieu-doan-u-minh-2">
            <span>Tìm hiểu thêm</span>Tượng bia tri ân Tiểu đoàn U Minh 2 <Icon name="next"/>
          </Link>}
          <HistoricalProfilesSection slug={a.slug} profiles={a.historicalProfiles} media={a.media} />
          <footer id={a.slug + "-sources"}><div><strong>Nguồn tư liệu</strong>
            {a.sources.map((source,n) => <a id={a.slug + "-ref-" + (n+1)} key={source} href={source} target="_blank" rel="noopener noreferrer">
              {n+1}. {sourceNames.get(source) ?? new URL(source).hostname} ↗
            </a>)}
          </div></footer>
        </Story>
        {next && <a className="readNext" href={"#" + next.slug}><span>Đọc tiếp</span>{next.title}<Icon name="next"/></a>}
      </article>;
    })}
  </Shell>;
}
