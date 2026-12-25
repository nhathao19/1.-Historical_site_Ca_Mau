"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "./shell";
import { Missing, read, type Site } from "./catalog";
import { Story } from "./story";
import styles from "./reader.module.css";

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
  return <article className={styles.reader}>
    <nav className={styles.crumbs} aria-label="Đường dẫn">
      <Link href="/">Trang chủ</Link>
      <span aria-hidden="true">/</span>
      <Link href="/bo-suu-tap">Bộ sưu tập</Link>
      <span aria-hidden="true">/</span>
      <Link href={"/?xa=" + encodeURIComponent(site.commune.slug)}>{site.commune.name}</Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{site.name}</span>
    </nav>
    <Story slug={slug} location={site} sources={sources?.links.map(l => l.href)} heading={<>
      <div className={styles.labels}><span>Hồ sơ di tích</span><span>Giáo dục truyền thống</span></div>
      <h1>{site.name}</h1>
      {!site.article?.sections.length && site.address && <p className={`address ${styles.address}`}><Icon name="pin"/>{site.address}</p>}
    </>} title={site.name} lead={site.introduction} article={site.article} media={site.media} milestones={site.milestones}>
      {site.educationalValue && <section className={`value ${styles.education}`}>
        <h2>Giá trị giáo dục</h2><p>{sources?.text ?? site.educationalValue}</p>
      </section>}
      <div className={styles.closing}>
        {sources && <footer id={slug + "-sources"} className={styles.sources}>
          <section aria-label="Nguồn tư liệu">
            <h2>Nguồn tư liệu</h2>
            {sources.links.map(({ href, hostname }, index) =>
              <a id={slug + "-ref-" + (index+1)} key={index + href} href={href} target="_blank" rel="noopener noreferrer">
                {index + 1}. {hostname}<span className="sr-only"> (mở trong thẻ mới)</span>
              </a>)}
          </section>
        </footer>}
        <nav className={styles.related} aria-label="Đọc tiếp">
          <h2>Khám phá thêm</h2>
          <div>
            <Link href="/truyen-thong"><span>Đọc tiếp</span><strong>Truyền thống Cà Mau</strong>Đọc chuyên đề →</Link>
            <Link href="/bo-suu-tap"><span>Bộ sưu tập</span><strong>Di tích Cà Mau</strong>Xem bộ sưu tập →</Link>
          </div>
        </nav>
      </div>
    </Story>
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
