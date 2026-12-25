"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "./shell";
import { Missing, read, type Site } from "./catalog";
import { Story } from "./story";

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

  const sources = site.educationalValue ? splitSources(site.educationalValue) : null;
  return <article className="article story">
    <nav className="breadcrumb" aria-label="Đường dẫn">
      <Link href={"/?xa=" + encodeURIComponent(site.commune.slug)} className="textBtn"><Icon name="back"/> {site.commune.name}</Link>
      <span aria-hidden="true" className="breadcrumbSep">/</span>
      <span className="breadcrumbCurrent" aria-current="page">{site.name}</span>
    </nav>
    <Story slug={slug} sources={sources?.links.map(l => l.href)} heading={<div>
      <div className="folio">Hồ sơ di tích</div>
      <h1>{site.name}</h1>
      {site.address && <p className="address"><Icon name="pin"/>{site.address}</p>}
    </div>} title={site.name} lead={site.introduction} article={site.article} media={site.media} milestones={site.milestones}>
      {site.educationalValue && <Education slug={slug} sources={sources} value={site.educationalValue}/>}
    </Story>
    <Link className="readNext" href="/truyen-thong"><span>Đọc tiếp</span>Truyền thống Cà Mau <Icon name="next"/></Link>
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

function Education({ value, slug, sources }: { value: string; slug: string; sources: ReturnType<typeof splitSources> }) {
  return <>
    <section className="value"><h2>Giá trị giáo dục</h2><p>{sources?.text ?? value}</p></section>
    {sources && <footer id={slug + "-sources"}>
      <section aria-label="Nguồn tư liệu">
        <strong>Nguồn tư liệu</strong>
        {sources.links.map(({ href, hostname }, index) =>
          <a id={slug + "-ref-" + (index+1)} key={index + href} href={href} target="_blank" rel="noopener noreferrer">
            {index + 1}. {hostname}<span className="sr-only"> (mở trong thẻ mới)</span>
          </a>)}
      </section>
    </footer>}
  </>;
}
