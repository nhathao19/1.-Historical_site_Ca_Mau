import type { ReactNode } from "react";
import { arrange, safeSource, type Article } from "../sites/article";
import { safeMedia, type Site } from "./catalog";
import { Photo } from "./photo";

function Paragraphs({ text }: { text: string }) {
  return text.split(/\r?\n\s*\r?\n/).map((p, i) => <p key={i}>{p}</p>);
}

type Props = {
  title: string; lead?: string | null; article?: Article; media: Site["media"];
  milestones?: Site["milestones"]; children?: ReactNode;
};

export function Story({ title, lead, article, media, milestones = [], children }: Props) {
  const layout = arrange(article ?? { sections: [], placements: [] }, media, milestones);
  const files = new Map(media.map(m => [m.id, m]));
  function figures(target: string) {
    return layout.placements.filter(p => p.target === target).map(p => {
      const file = files.get(p.mediaId);
      const src = file && safeMedia(file.url);
      if (!file || !src) return null;
      const caption = article ? p.caption : file.altText;
      return <figure key={file.id}>
        {file.type === "IMAGE" ? <Photo eager={target === "hero"} url={src} alt={file.altText || title}/> :
          <video controls playsInline preload="none" src={src} aria-label={file.altText || "Video về " + title}>
            Trình duyệt chưa hỗ trợ video.
          </video>}
        {(caption || p.credit || p.source) && <figcaption>
          {caption}
          {p.credit && <span>{p.credit}</span>}
          {safeSource(p.source) && <a href={p.source} target="_blank" rel="noopener noreferrer">Nguồn tư liệu ↗</a>}
        </figcaption>}
      </figure>;
    });
  }

  return <>
    {lead && <div className="lead"><Paragraphs text={lead}/></div>}
    {figures("hero")}
    {layout.sections.map(section => <section key={section.id} className="proseBlock">
      {section.heading && <h2>{section.heading}</h2>}
      <Paragraphs text={section.body}/>
      {figures("section:" + section.id)}
    </section>)}
    {!!milestones.length && <section>
      <h2>Dấu mốc lịch sử</h2>
      <ol>{[...milestones].sort((a, b) => a.sortOrder - b.sortOrder).map(point => <li key={point.id}>
        {point.dateLabel && <b>{point.dateLabel}</b>}<h3>{point.title}</h3>
        {point.description && <Paragraphs text={point.description}/>}
        {figures("milestone:" + point.id)}
      </li>)}</ol>
    </section>}
    {children}
    {figures("gallery")}
  </>;
}
