import { invalid, object, patchInput, text } from "../sites/admin-input";
import { safeSource } from "../sites/article";
import type { Edition } from "./content";
import { historicalProfilesInput } from "./profiles";

export function editionInput(input: unknown): Edition {
  const raw = object(input, ["slug","title","lead","article","milestones","sources","historicalProfiles"], "body");
  const slug = text(raw.slug, "slug", 240);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug === "noi-dung") invalid("slug", "Dùng chữ thường không dấu, số và dấu gạch nối.");
  const title = text(raw.title, "title", 240);
  const lead = text(raw.lead, "lead");
  if (!title || !lead) invalid("title", "Cần tiêu đề và lời dẫn.");
  if (!Array.isArray(raw.sources) || !raw.sources.length) invalid("sources", "Cần ít nhất một nguồn.");
  const sources = raw.sources.map(s => text(s, "sources", 2048));
  if (!sources.every(safeSource) || new Set(sources).size !== sources.length) invalid("sources", "Cần địa chỉ HTTPS riêng cho mỗi nguồn.");
  const { article, milestones } = patchInput({ article: raw.article, milestones: raw.milestones });
  if (!article?.sections.length || !milestones) invalid("article", "Cần ít nhất một phần có nội dung và danh sách mốc.");
  const ids = new Set(article.sections.map(s => s.id));
  const points = milestones.map(p => {
    if (!p.id || ids.has(p.id)) invalid("milestones", "Mỗi mốc cần mã riêng.");
    ids.add(p.id);
    return { ...p, id: p.id };
  });
  const edition: Edition = { slug, title, lead, article, sources, milestones: points.sort((a,b) => a.sortOrder - b.sortOrder) };
  // Preserve backward compatibility with A-12.3/originals: omit field when not provided.
  // Explicit null is rejected (400); pass [] to intentionally clear.
  if (Object.hasOwn(raw, "historicalProfiles") && raw.historicalProfiles !== undefined) {
    if (raw.historicalProfiles === null) {
      invalid("historicalProfiles", "Không nhận null; bỏ trường để giữ nguyên hoặc gửi [] để xóa.");
    }
    edition.historicalProfiles = historicalProfilesInput(raw.historicalProfiles);
  }
  return edition;
}
