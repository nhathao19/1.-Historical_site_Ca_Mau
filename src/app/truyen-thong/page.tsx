import Link from "next/link";
import { Shell, Icon, Landscape } from "@/modules/learning/shell";
import { Photo } from "@/modules/learning/photo";
import { safeMedia } from "@/modules/learning/catalog";
import { Story } from "@/modules/learning/story";
import { safeSource } from "@/modules/sites/article";
import styles from "@/modules/learning/reader.module.css";
import library from "./tradition.module.css";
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
  const cards = live.map((a, index) => {
    const cover = a.article.placements.find(p => p.target === "hero");
    const image = cover && a.media.find(m => m.id === cover.mediaId && m.type === "IMAGE");
    const src = image && safeMedia(image.url);
    return {
      entry: a, number: String(index + 1).padStart(2, "0"),
      photo: cover && image && src ? { ...cover, src, alt: image.altText || a.title } : null,
    };
  });
  const featured = cards.find(card => card.photo)?.photo;

  return <Shell tradition>
    <div className={library.library}>
      <div className={library.intro}>
        <div>
          <span className={library.tag}>Thư viện chuyên đề công khai</span>
          <h1>Truyền thống &amp;<br/> Chuyên đề văn hóa</h1>
          <p>Đọc những câu chuyện lịch sử Cà Mau qua các dấu mốc, hình ảnh và tư liệu được giới thiệu trong từng chuyên đề.</p>
        </div>
        {featured ? <figure>
          <div className={library.image}><Photo eager url={featured.src} alt={featured.alt}/></div>
          <figcaption>
            <span>{featured.caption || featured.alt}</span>
            {featured.credit && <small>{featured.credit}</small>}
            {featured.source && safeSource(featured.source) &&
              <a href={featured.source} target="_blank" rel="noopener noreferrer">Nguồn tư liệu ↗</a>}
          </figcaption>
        </figure> : <div className={library.landscape}><Landscape/></div>}
      </div>
      {cards.length > 0 ? <>
        <div className={library.toolbar}>
          <nav aria-label="Đi nhanh đến chuyên đề">
            <a href="#_chuyen-de">Tất cả chuyên đề</a>
            {cards.map(({ entry, number }) => <a key={entry.slug} href={"#" + entry.slug}
              title={entry.title}>Chuyên đề {number}<span className="sr-only"> · {entry.title}</span></a>)}
          </nav>
          <span>{cards.length} chuyên đề</span>
        </div>
        <nav id="_chuyen-de" className={`editionIndex ${library.cards}`} aria-label="Mục lục chuyên đề">
          {cards.map(({ entry, number, photo }) => <a key={entry.slug} href={"#" + entry.slug} className={library.card}>
            {photo ? <div className={library.image}><Photo url={photo.src} alt=""/></div> :
              <div className={library.book} aria-hidden="true"><Icon name="book"/></div>}
            <div className={library.cardText}>
              <span>Chuyên đề {number}</span>
              <h2>{entry.title}</h2>
              <p>{entry.lead}</p>
            </div>
            <div className={library.cardFoot}>
              <span>{entry.article.sections.length} phần</span>
              <strong>Đọc chuyên đề →</strong>
            </div>
          </a>)}
        </nav>
      </> : <p>Chưa có chuyên đề đang công khai.</p>}
      <div className={library.info}>
        <div>
          <h2>Nguồn tư liệu</h2>
          <p>Chọn số trong ngoặc vuông để xem nguồn trích dẫn hoặc mở danh sách nguồn ở cuối mỗi bài.</p>
        </div>
        <Link href="/bo-suu-tap">Xem bộ sưu tập di tích</Link>
      </div>
    </div>
    {all.map(a => {
      if (a.removed) return ["llvt-ca-mau","trung-doan-896"].includes(a.slug) ?
        <p className={library.retired} key={a.slug} id={a.slug}>Chuyên đề này đã ngừng đăng.</p> : null;
      const i = live.indexOf(a);
      const next = live[i+1];
      return <article className={styles.reader} key={a.slug} id={a.slug}>
        <Story {...a} tradition heading={<>
          <div className={styles.labels}><span>Chuyên đề {String(i+1).padStart(2, "0")}</span>
            <span>Truyền thống Cà Mau</span>
          </div>
          <h2>{a.title.replace(/Cà Mau$/, "Cà\u00a0Mau")}</h2>
        </>}>
          <HistoricalProfilesSection slug={a.slug} profiles={a.historicalProfiles} media={a.media} />
          <div className={styles.closing}>
            <footer id={a.slug + "-sources"} className={styles.sources}>
              <h2>Nguồn tư liệu</h2>
              {a.sources.map((source,n) => <a id={a.slug + "-ref-" + (n+1)} key={source} href={source} target="_blank" rel="noopener noreferrer">
                {n+1}. {sourceNames.get(source) ?? new URL(source).hostname} ↗
              </a>)}
            </footer>
            <nav className={styles.related} aria-label={"Đọc tiếp · " + a.title}>
              <h2>Khám phá thêm</h2>
              <div>
                {a.slug === "trung-doan-896" && <Link href="/di-tich/tuong-bia-tri-an-tieu-doan-u-minh-2">
                  <span>Tìm hiểu thêm</span><strong>Tượng bia tri ân Tiểu đoàn U Minh 2</strong>Xem di tích →
                </Link>}
                {next && <a href={"#" + next.slug}><span>Đọc tiếp</span><strong>{next.title}</strong>Đọc chuyên đề →</a>}
                <a href="#_chuyen-de"><span>Thư viện</span><strong>Tất cả chuyên đề</strong>Về mục lục ↑</a>
              </div>
            </nav>
          </div>
        </Story>
      </article>;
    })}
  </Shell>;
}
