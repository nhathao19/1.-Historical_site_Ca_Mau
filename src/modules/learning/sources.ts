export function splitSources(value: string) {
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
