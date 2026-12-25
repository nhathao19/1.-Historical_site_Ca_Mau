import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { patchInput } from "../../src/modules/sites/admin-input";
import { safeSource } from "../../src/modules/sites/article";
import { entries } from "../demo-data";
import { stories } from "./content";

export class PackError extends Error {}
export const slugs = ["khu-luu-niem-nhac-si-cao-van-lau", "cai-nhuc-tan-thanh", "dinh-than-tan-thanh", "dinh-than-tan-dinh"];
const education = (value: string, sources: string[]) => [value, "", "Nguồn tham khảo", ...sources].join("\n");
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function prepare(slug: string) {
  const index = slugs.indexOf(slug);
  const entry = entries.find(e => e.slug === slug);
  const story = stories.find(s => s.slug === slug);
  const code = index === 0 ? "31825" : "32025";
  const commune = index === 0 ? "Phường Bạc Liêu" : "Phường Tân Thành";
  if (index < 0 || !entry || !story || entry.sourceCode !== code || story.code !== code || entry.commune !== commune ||
      !story.sources.every(safeSource)) throw new PackError("Sai phạm vi hoặc nguồn.");
  const before = {
    address: entry.address ?? null, introduction: entry.introduction,
    educationalValue: education(entry.value, entry.sources), article: null,
    milestones: entry.dates.map(([dateLabel, title], sortOrder) => ({ dateLabel, title, sortOrder, description: null })),
  };
  const sections = [["Tiểu sử di tích", story.biography], ...story.topics].map(([heading, body], i) => ({
    id: "a1200001-0000-4000-8000-" + String(index * 10 + i).padStart(12, "0"), heading, body,
  }));
  const mapping = story.events.map(event => event[4]);
  const used = mapping.filter(i => i !== undefined);
  if (used.length !== entry.dates.length || used.some((i, n) => i !== n))
    throw new PackError("Thiếu hoặc trùng liên kết mốc gốc.");
  const after = {
    address: story.address, introduction: story.introduction,
    educationalValue: education(story.value, story.sources), article: { sections, placements: [] },
    milestones: story.events.map(([dateLabel, title, body, ref], sortOrder) => {
      if (!story.sources[ref - 1]) throw new PackError("Sai chỉ số nguồn.");
      return { dateLabel, title, sortOrder, description: body + " [" + ref + "]" };
    }),
  };
  patchInput(after);
  return { name: entry.name, slug, code, commune, before, after, mapping };
}

export type Snapshot = {
  slug: string; name: string; deletedAt: Date | null;
  commune: { name: string; sourceCode: string; isActive: boolean };
  address: string | null; introduction: string | null; educationalValue: string | null; article: unknown;
  milestones: { id: string; title: string; dateLabel: string | null; description: string | null; sortOrder: number }[];
};

export function plan(rows: Snapshot[]) {
  if (rows.length !== slugs.length) throw new PackError("Cần đủ bốn bài.");
  return slugs.map(slug => {
    const expected = prepare(slug);
    const row = rows.find(r => r.slug === slug);
    if (!row || row.deletedAt || row.name !== expected.name || !row.commune.isActive ||
        row.commune.sourceCode !== expected.code || row.commune.name !== expected.commune)
      throw new PackError("Sai bài hoặc địa bàn " + slug);
    const snapshot = {
      address: row.address, introduction: row.introduction, educationalValue: row.educationalValue, article: row.article,
      milestones: row.milestones.map(({ dateLabel, title, description, sortOrder }) => ({ dateLabel, title, description, sortOrder })),
    };
    const skip = isDeepStrictEqual(snapshot, expected.after);
    if (!skip && !isDeepStrictEqual(snapshot, expected.before))
      throw new PackError("Bài khác seed hoặc đã biên tập, dừng toàn bộ " + slug);
    const milestones = expected.after.milestones.map((m, i) => {
      const match = skip ? i : expected.mapping[i];
      return { ...m, id: match === undefined ? undefined : row.milestones[match].id };
    });
    return { slug, skip, data: { ...expected.after, milestones } };
  });
}

export function seedPreview() {
  return slugs.map(slug => {
    const s = prepare(slug);
    return { ...s.before, name: s.name, slug, deletedAt: null,
      commune: { name: s.commune, sourceCode: s.code, isActive: true },
      milestones: s.before.milestones.map((m, i) => ({ ...m, id: slug + "-" + i })) };
  });
}

export function mode(args: string[]) {
  if (!args.length || (args.length === 1 && args[0] === "--dry-run")) return { restore: false };
  if (args.length === 1 && args[0] === "--restore-dry-run") return { restore: true };
  if (args.length === 2 && args[0] === "--apply-restore" && /^[a-f0-9]{64}$/.test(args[1]))
    return { restore: true, expected: args[1] };
  throw new PackError("Tham số không hợp lệ.");
}
