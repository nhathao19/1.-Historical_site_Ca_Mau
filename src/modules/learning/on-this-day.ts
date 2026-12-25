import { splitSources } from "./sources";

export function vietnamDay(now: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit",
  }).format(now);
}

export function matchesDay(label: string | null, today: string) {
  // Only complete day/month labels. A yearless 29/02 is valid on leap days.
  const match = label?.trim().match(/^(\d{1,2})([./-])(\d{1,2})(?:\2(\d{4}))?$/);
  if (!match) return false;
  const [, d, , m, y] = match;
  if (!y && match[2] !== "/") return false; // A bare dash can also denote a range.
  const year = Number(y ?? 2000);
  const date = new Date(0);
  date.setUTCFullYear(year, Number(m) - 1, Number(d));
  return year > 0 && date.getUTCFullYear() === year && date.getUTCMonth() + 1 === Number(m) &&
    date.getUTCDate() === Number(d) && d.padStart(2, "0") + "/" + m.padStart(2, "0") === today;
}

export function eventNote(description: string | null, education: string | null) {
  const text = description?.trim() ?? "";
  const citation = text.match(/\[(\d+(?:,\s*\d+)*)\]$/);
  const links = citation && education ? splitSources(education)?.links : null;
  if (!citation || !links) return { text, sources: [] };
  const ids = [...new Set(citation[1].split(",").map(Number))];
  if (ids.some(id => id < 1 || id > links.length)) return { text, sources: [] };
  return { text: text.slice(0, citation.index).trimEnd(), sources: ids.map(id => links[id - 1]) };
}
