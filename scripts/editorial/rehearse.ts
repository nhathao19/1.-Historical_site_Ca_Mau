import assert from "node:assert/strict";
import { isDeepStrictEqual as same } from "node:util";
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";
import { guard, testName } from "../auth-target";
import { verifyCommunes } from "../../src/modules/communes/commune-import";
import { articleInput, createInput, patchInput } from "../../src/modules/sites/admin-input";
import { createSiteIn, patchSiteIn } from "../../src/modules/sites/admin-sites";
import { visibleArticle } from "../../src/modules/sites/article";
import { originals } from "../../src/modules/traditions/content";
import { publishIn } from "../../src/modules/traditions/service";
import { editionInput } from "../../src/modules/traditions/input";
import { expansion } from "./expansion";

type Tx = Prisma.TransactionClient;

async function checkedArticle(tx: Tx, owner: { siteId: string } | { traditionId: string },
  raw: unknown, points: { id: string }[]) {
  const article = articleInput(raw);
  const files = await tx.siteMedia.findMany({ where: { ...owner, status: "READY", objectDeletedAt: null } });
  assert(same(visibleArticle(article,points,files).article, article), "Tư liệu hoặc vị trí đã thay đổi");
  assert(!article.placements.some(p => p.target === "hero" &&
    !files.some(m => m.id === p.mediaId && m.mediaType === "IMAGE")), "Sai loại ảnh đầu bài");
  return article;
}

// Exposed only to the guarded database rehearsal. There is no apply mode on the CLI.
export async function rehearse(db: PrismaClient, root: string, expected: string) {
  await guard(db, testName);
  const plan = expansion(root);
  assert.equal(plan.hash, expected, "Sai mã kế hoạch");
  return db.$transaction(async tx => {
    const areas = await verifyCommunes(tx);
    const result = { created: 0, supplemented: 0, editions: 0, skipped: 0 };
    for (const item of [...plan.sites,...plan.updates]) {
      const { slug, name, code, data } = item;
      const communeId = areas.find(a => a.sourceCode === code)!.id;
      const found = await tx.site.findMany({
        where: { OR: [{ slug }, { name: { equals: name, mode: "insensitive" } }] },
        include: { milestones: { orderBy: { sortOrder: "asc" } } },
      });
      if (!found.length && !("base" in item)) {
        await createSiteIn(tx, createInput({ ...data, slug, name, communeId }));
        result.created++;
        continue;
      }
      const row = found[0];
      assert(found.length === 1 && !row.deletedAt && row.slug === slug && row.name === name &&
        row.communeId === communeId, "Sai định danh " + slug);
      const { address, introduction, educationalValue, milestones } = row;
      const { sections, placements } = await checkedArticle(tx, { siteId: row.id }, row.article, milestones);
      const current = { address, introduction, educationalValue, article: { sections, placements: [] },
        milestones: milestones.map(({ title, dateLabel, description, sortOrder }) => ({ title, dateLabel, description, sortOrder })) };
      if (same(current, data)) { result.skipped++; continue; }
      const update = plan.updates.find(u => u.slug === slug);
      assert(update && same(current,update.base), "Nội dung khác bản duyệt " + slug);
      const next = data.milestones.map(m => {
        const old = milestones.find(p => p.dateLabel === m.dateLabel && p.title === m.title);
        return old ? { ...m, id: old.id } : m;
      });
      assert(milestones.every(p => next.some(m => "id" in m && m.id === p.id)), "Thiếu mã mốc cũ");
      await patchSiteIn(tx, row.id, patchInput({ educationalValue: data.educationalValue,
        article: { ...data.article, placements }, milestones: next }));
      result.supplemented++;
    }
    for (const edition of plan.editions) {
      const { slug } = edition;
      assert.equal(slug, "llvt-ca-mau", "Chỉ cho phép cập nhật chuyên đề LLVT");
      const old = await tx.traditionArticle.findUnique({ where: { slug } });
      assert(!old?.deletedAt, "Từ chối đăng lại bài đã ẩn");
      if (!old) await publishIn(tx, edition);
      else {
        const { title, lead, sources, milestones } = old;
        const current = editionInput({ slug, title, lead, sources, milestones, article: old.article });
        const { placements } = await checkedArticle(tx,{ traditionId: old.id },old.article,current.milestones);
        current.article.placements = [];
        if (same(current,edition)) { result.skipped++; continue; }
        assert(same(current,originals.find(o => o.slug === slug)), "Chuyên đề đã biên tập " + slug);
        const next = editionInput({ ...edition, article: { ...edition.article, placements } });
        // Reject removed placement targets rather than silently moving their media.
        await publishIn(tx,next,{ id: old.id, version: old.updatedAt.toISOString() });
      }
      result.editions++;
    }
    return result;
  }, { isolationLevel: "Serializable", timeout: 30000 });
}
