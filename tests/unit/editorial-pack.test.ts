import { validateSnapshot } from "../../src/modules/communes/boundary-validation";
import { expect, test } from "vitest";
import { mode, plan, planAll, prepare, seedPreview, type Snapshot } from "../../scripts/editorial/pack";

test("four exact slugs, two wards, original IDs and replay without writes", () => {
  const rows = seedPreview();
  expect(rows.map(r => r.commune.sourceCode)).toEqual(["31825", "32025", "32025", "32025"]);
  const actions = plan(rows);
  expect(actions.map(a => a.data.milestones.length)).toEqual([3, 7, 5, 3]);
  const next = actions.map(({ data, skip }, i) => {
    expect(skip).toBe(false);
    expect(data.article.sections).toHaveLength(3);
    expect(data.article.sections[0].heading).toBe("Tiểu sử di tích");
    expect(data.article.placements).toEqual([]);
    expect(data.milestones.filter(m => m.id).map(m => m.id)).toEqual(rows[i].milestones.map(m => m.id));
    expect(new Set(data.milestones.map(m => m.dateLabel)).size).toBe(data.milestones.length);
    expect(data.educationalValue.split("\nNguồn tham khảo\n")[1].split("\n").every(s => s.startsWith("https://"))).toBe(true);
    // Simulate unique (siteId,sortOrder) at every step, not only at commit.
    const slots = new Map(rows[i].milestones.map(m => [m.id, m.sortOrder]));
    for (const m of data.milestones.slice().reverse()) {
      slots.set(m.id ?? "new-" + m.sortOrder, m.sortOrder);
      expect(new Set(slots.values()).size).toBe(slots.size);
    }
    return { ...rows[i], ...data, milestones: data.milestones.map(m => ({ ...m, id: m.id ?? "new-" + m.sortOrder })) };
  });
  expect(plan(next).every(a => a.skip)).toBe(true);
  expect(next[1].milestones[1].dateLabel).toBe("Tháng 10/1930");
  expect(next[3].milestones[1].dateLabel).toContain("âm lịch");
});

test("reject changes to user data and target scope", () => {
  const rows: Snapshot[] = seedPreview();
  for (const change of [{ article: { sections: [] } }, { introduction: "edited" }, { deletedAt: new Date() },
    { commune: rows[1].commune }, { milestones: [] }, { slug: rows[2].slug }]) {
    expect(() => plan([{ ...rows[0], ...change }, ...rows.slice(1)])).toThrow();
  }
  expect(() => plan(rows.slice(1))).toThrow();
  expect(() => prepare("hon-da-bac")).toThrow();
  expect(mode([]).restore).toBe(false);
  expect(mode(["--dry-run"]).restore).toBe(false);
  for (const args of [["--apply"], ["--apply-restore"], ["--apply-restore", "wrong"], ["ca_mau_a03_dev"]])
    expect(() => mode(args)).toThrow();
});

test("seven scoped articles, active snapshot only, no duplicate creates or overwrite", () => {
  const areas = validateSnapshot().map(a => ({ ...a, id: a.sourceCode }));
  const rows = seedPreview();
  const { updates, additions } = planAll(rows, areas);
  expect(updates).toHaveLength(4);
  expect(updates[1].data.milestones[5].description).toContain("[1]");
  expect(additions.map(a => a.communeId)).toEqual(["32244", "31864", "31894"]);
  expect(additions.every(a => !a.skip && a.data.milestones.length === 5)).toBe(true);
  const created = additions.map(({ slug, name, communeId, data }) => ({
    ...data, slug, name, deletedAt: null, commune: areas.find(a => a.id === communeId)!,
    milestones: data.milestones.map((m, i) => ({ ...m, id: String(i) })),
  }));
  expect(planAll([...rows, ...created], areas).additions.every(a => a.skip)).toBe(true);
  const first = created[0];
  for (const change of [{ deletedAt: new Date() }, { name: "Khác" }, { slug: "khac" },
    { introduction: "Đã sửa" }, { commune: created[1].commune }])
    expect(() => planAll([...rows, { ...first, ...change }], areas)).toThrow();
  expect(() => planAll(rows, areas.map(a => a.id === "32244" ? { ...a, isActive: false } : a))).toThrow();
});
