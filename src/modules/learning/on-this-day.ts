import { splitSources } from "./sources";

export function vietnamDay(now: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit",
  }).format(now);
}

function calendarDay(label: string | null) {
  // Only complete day/month labels. A yearless 29/02 is valid on leap days.
  const match = label?.trim().match(/^(\d{1,2})([./-])(\d{1,2})(?:\2(\d{4}))?$/);
  if (!match) return null;
  const [, d, , m, y] = match;
  if (!y && match[2] !== "/") return null; // A bare dash can also denote a range.
  const year = Number(y ?? 2000);
  const date = new Date(0);
  date.setUTCFullYear(year, Number(m) - 1, Number(d));
  return year > 0 && date.getUTCFullYear() === year && date.getUTCMonth() + 1 === Number(m) &&
    date.getUTCDate() === Number(d) ? d.padStart(2, "0") + "/" + m.padStart(2, "0") : null;
}

export function matchesDay(label: string | null, today: string) {
  return calendarDay(label) === today;
}

export function selectEvents<T extends { dateLabel: string | null }>(rows: T[], now: Date) {
  const today = vietnamDay(now);
  const year = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric",
  }).format(now));
  const [d, m] = today.split("/").map(Number);
  const start = Date.UTC(year, m - 1, d);
  let closest = Infinity;
  let upcoming: string | null = null;
  const events: T[] = [];
  for (const row of rows) {
    const label = calendarDay(row.dateLabel);
    if (!label) continue;
    const [day, month] = label.split("/").map(Number);
    // A leap day may be eight years away across a non-leap century.
    for (let y = year; y <= year + 8; y++) {
      const candidate = Date.UTC(y, month - 1, day);
      if (candidate < start || new Date(candidate).getUTCDate() !== day) continue;
      if (candidate < closest) {
        closest = candidate;
        upcoming = candidate === start ? null : label;
        events.length = 0;
      }
      if (candidate === closest && events.length < 3) events.push(row);
      break;
    }
  }
  return { events, upcoming };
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
