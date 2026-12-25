export type Section = { id: string; heading: string; body: string };
export type Placement = { mediaId: string; target: string; caption: string; credit: string; source: string };
export type Article = { sections: Section[]; placements: Placement[] };

export function safeSource(raw: string) {
  if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(raw) || /[\s\\<>"\p{Cc}]/u.test(raw)) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

// Only server-validated documents are stored. Old rows omit the extension entirely.
export function visibleArticle(raw: unknown, points: { id: string }[], media: { id: string }[]) {
  if (!raw) return {};
  const { sections, placements } = raw as Article;
  const targets = new Set(["hero", "gallery", ...sections.map(s => "section:" + s.id),
    ...points.map(p => "milestone:" + p.id)]);
  const ready = new Set(media.map(m => m.id));
  return { article: { sections, placements: placements.filter(p => ready.has(p.mediaId))
    .map(p => targets.has(p.target) ? p : { ...p, target: "gallery" }) } };
}

// Unplaced READY files (including new uploads) keep the original displayOrder.
export function arrange(article: Article, media: { id: string }[], points: { id?: string }[]): Article {
  const current = visibleArticle(article, points.filter((p): p is { id: string } => !!p.id), media).article!;
  const used = new Set(current.placements.map(p => p.mediaId));
  for (const file of media) {
    if (!used.has(file.id)) current.placements.push({
      mediaId: file.id, target: "gallery", caption: "", credit: "", source: "",
    });
  }
  return current;
}
