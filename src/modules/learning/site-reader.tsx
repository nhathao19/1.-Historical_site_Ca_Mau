"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "./shell";
import { Missing, read, safeMedia, type Site } from "./catalog";
import { Photo } from "./photo";

export function SiteReader({ slug }: { slug: string }) {
  const [site, setSite] = useState<Site>();
  const [problem, setProblem] = useState<"missing" | "error">();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    read<{ data: Site }>("/api/sites/" + encodeURIComponent(slug), controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (data?.slug !== slug || !data.commune || !Array.isArray(data.milestones) || !Array.isArray(data.media)) throw Error();
      setSite(data);
      document.title = data.name + " | Giáo dục truyền thống Cà Mau";
    }).catch(error => { if (!controller.signal.aborted) setProblem(error instanceof Missing ? "missing" : "error"); });
    return () => controller.abort();
  }, [slug, attempt]);

  if (!site) return <section className="notice panel" role="status">
    {!problem ? "Đang tải tư liệu…" : <>
      <h1>{problem === "missing" ? "Không tìm thấy di tích" : "Không thể tải tư liệu"}</h1>
      {problem === "error" && <button className="action" onClick={() => {
        setProblem(undefined); setAttempt(n => n + 1);
      }}>Thử lại</button>}
      <Link href="/" className="textBtn"><Icon name="back"/> Về bản đồ</Link>
    </>}
  </section>;

  return <article className="article">
    <Link href={"/?xa=" + encodeURIComponent(site.commune.slug)} className="textBtn"><Icon name="back"/> {site.commune.name}</Link>
    <h1>{site.name}</h1>
    {site.address && <p className="address"><Icon name="pin"/>{site.address}</p>}
    {site.introduction && <p className="lead">{site.introduction}</p>}
    {site.milestones.length > 0 && <section>
      <h2>Dấu mốc lịch sử</h2>
      <ol>{[...site.milestones].sort((a, b) => a.sortOrder - b.sortOrder).map(point => <li key={point.id}>
        {point.dateLabel && <b>{point.dateLabel}</b>}<h3>{point.title}</h3>
        {point.description && <p>{point.description}</p>}
      </li>)}</ol>
    </section>}
    {site.educationalValue && <Education value={site.educationalValue}/>}
    {site.media.map(item => {
      const src = safeMedia(item.url);
      if (!src) return null;
      return <figure key={item.id}>
        {item.type === "IMAGE" ? <Photo url={src} alt={item.altText || site.name}/> :
          <video controls playsInline preload="none" src={src} aria-label={item.altText || "Video về " + site.name}>
            Trình duyệt chưa hỗ trợ video.
          </video>}
        {item.altText && <figcaption>{item.altText}</figcaption>}
      </figure>;
    })}
  </article>;
}

function splitSources(value: string) {
  const lines = value.trimEnd().split(/\r?\n/);
  const marker = lines.findIndex(line => line.trim() === "Nguồn tham khảo");
  const text = lines.slice(0, marker).join("\n").trimEnd();
  if (marker < 1 || !text.trim() || marker === lines.length - 1) return null;

  const links = [];
  for (const line of lines.slice(marker + 1)) {
    const href = line.trim();
    if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(href) || /[\s\\<>"\p{Cc}]|%(?![\da-f]{2})/iu.test(href)) return null;
    try {
      const url = new URL(href);
      if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
      links.push({ href, hostname: url.hostname });
    } catch { return null; }
  }
  return { text, links };
}

function Education({ value }: { value: string }) {
  const sources = splitSources(value);
  return <>
    <section className="value"><h2>Giá trị giáo dục</h2><p>{sources?.text ?? value}</p></section>
    {sources && <footer>
      <section aria-label="Nguồn tư liệu">
        <strong>Nguồn tư liệu</strong>
        {sources.links.map(({ href, hostname }, index) =>
          <a key={index + href} href={href} target="_blank" rel="noopener noreferrer">
            {index + 1}. {hostname}<span className="sr-only"> (mở trong thẻ mới)</span>
          </a>)}
      </section>
    </footer>}
  </>;
}
