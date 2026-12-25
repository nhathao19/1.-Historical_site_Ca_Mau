import type { ReactNode } from "react";
import { arrange, safeSource, type Article } from "../sites/article";
import { safeMedia, type Site } from "./catalog";
import { Landscape } from "./shell";
import { Photo } from "./photo";

function paragraphs(text: string, slug: string, count: number) {
  return text.split(/\r?\n\s*\r?\n/).map((p, i) => <p key={i}>
    {p.split(/(\[\d+(?:,\s*\d+)*\])/).map((chunk,j) => {
      if (j % 2 === 0) return chunk;
      const ids = chunk.slice(1,-1).split(",").map(Number);
      if (ids.some(n => n < 1 || n > count)) return chunk;
      return <span key={j} className="citations">[{ids.map((n,k) =>
        <span key={k}>{k > 0 && ", "}<a href={"#" + slug + "-ref-" + n} aria-label={"Nguồn " + n}>{n}</a></span>)}]</span>;
    })}
  </p>);
}

type Props = {
  slug: string; sources?: string[]; title: string; lead?: string | null; article?: Article; media: Site["media"];
  milestones?: Site["milestones"]; children?: ReactNode; heading?: ReactNode; tradition?: boolean;
};

export function Story({ slug, sources = [], title, lead, article, media, milestones = [], children, heading, tradition }: Props) {
  const layout = arrange(article ?? { sections: [], placements: [] }, media, milestones);
  const files = new Map(media.map(m => [m.id, m]));
  function figures(target: string) {
    return layout.placements.filter(p => p.target === target).map(p => {
      const file = files.get(p.mediaId);
      const src = file && safeMedia(file.url);
      if (!file || !src) return null;
      const caption = p.caption || file.altText;
      const source = safeSource(p.source) ? p.source : null;
      return <figure key={file.id} className={target === "hero" ? "heroPhoto" : undefined}>
        {file.type === "IMAGE" ? <Photo eager={target === "hero"} url={src} alt={file.altText || title}/> :
          <video controls playsInline preload="none" src={src} aria-label={file.altText || "Video về " + title}>
            Trình duyệt chưa hỗ trợ video.
          </video>}
        {(caption || p.credit || source) && <figcaption>
          {caption}
          {p.credit && <span>{p.credit}</span>}
          {source && <a href={source} target="_blank" rel="noopener noreferrer">Nguồn tư liệu ↗</a>}
        </figcaption>}
      </figure>;
    });
  }

  const gallery = figures("gallery").filter(Boolean);
  let part = 0;
  return <>
    <div className="opener">
      {heading}
      {lead && <div className="lead">{paragraphs(lead, slug, sources.length)}</div>}
      {tradition && !layout.placements.some(p => p.target === "hero") && <Landscape/>}
    </div>
    {figures("hero")}
    {layout.sections.length > 0 && <details className="storyIndex">
      <summary>Trong bài viết <span>{layout.sections.length} phần</span></summary>
      <nav aria-label={"Mục lục · " + title}>
        {layout.sections.map((s,i) => <a key={s.id} href={"#" + slug + "-part-" + s.id}>{s.heading || "Phần " + (i+1)}</a>)}
        {!!milestones.length && <a href={"#" + slug + "-dates"}>Dấu mốc lịch sử</a>}
        {!!gallery.length && <a href={"#" + slug + "-gallery"}>Thư viện tư liệu</a>}
        {tradition && <a href={"#" + slug + "-leaders"}>Lãnh đạo qua các thời kỳ</a>}
        {!!sources.length && <a href={"#" + slug + "-sources"}>Nguồn tư liệu</a>}
      </nav>
    </details>}
    {layout.sections.map(section => <section id={slug + "-part-" + section.id} key={section.id} className="proseBlock"
      data-biography={!tradition && section.heading.trim().normalize().toLowerCase() === "tiểu sử di tích" || undefined}>
      {tradition && section.heading === "16 chữ vàng" ?
        <blockquote><strong>{section.heading}</strong>{section.body.split(/(?<=,) |\n/).map((line,i) =>
          <span key={i}>{line}{" "}</span>)}</blockquote> :
        <>
          {section.heading && <h2 data-part={String(++part).padStart(2,"0")}>{section.heading}</h2>}
          {paragraphs(section.body, slug, sources.length)}
        </>}
      {figures("section:" + section.id)}
    </section>)}
    {!!milestones.length && <section id={slug + "-dates"} className="chronicle">
      <h2>Dấu mốc lịch sử</h2>
      <ol>{[...milestones].sort((a, b) => a.sortOrder - b.sortOrder).map(point => <li key={point.id}>
        {point.dateLabel && <b>{point.dateLabel}</b>}<h3>{point.title}</h3>
        {point.description && paragraphs(point.description, slug, sources.length)}
        {figures("milestone:" + point.id)}
      </li>)}</ol>
    </section>}
    {!!gallery.length && <div className="storyGallery" id={slug + "-gallery"}>
      <h2>Thư viện tư liệu</h2>
      <div>{gallery}</div>
    </div>}
    {children}
  </>;
}
