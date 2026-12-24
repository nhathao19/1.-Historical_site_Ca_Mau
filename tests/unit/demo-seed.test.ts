import { expect, test } from "vitest";
import { validateSnapshot } from "../../src/modules/communes/boundary-validation";
import { entries, planDemo } from "../../scripts/demo-data";

const areas = validateSnapshot().map(a => ({ ...a, id: "id-" + a.sourceCode }));

test("five approved slugs resolve to five exact snapshot names with nine ordered dates", () => {
  const plan = planDemo(areas, []);
  expect(plan.map(r => r.communeId)).toEqual(["id-32104", "id-31942", "id-31894", "id-31825", "id-32134"]);
  expect(plan.flatMap(r => r.entry.dates.map(([date]) => date))).toEqual([
    "22/6/2009", "1928", "1991", "1998", "2014", "29/4/1964", "1976", "1983", "27/7/2026",
  ]);
  const existing = plan.map(({ entry, communeId }) => ({ slug: entry.slug, communeId }));
  expect(planDemo(areas, existing).every(r => r.skip)).toBe(true);
  expect(() => planDemo(areas, [{ ...existing[4], communeId: existing[0].communeId }])).toThrow(/địa bàn khác/);
});

test("reject missing, inactive or renamed communes and duplicate slugs", () => {
  expect(() => planDemo(areas.slice(1), [])).toThrow();
  for (const change of [{ isActive: false }, { name: "Sai" }, { sourceCode: "032104" }]) {
    expect(() => planDemo(areas.map(a => a.sourceCode === "32104" ? { ...a, ...change } : a), [])).toThrow(/32104/);
  }
  expect(() => planDemo(areas, [], entries.map(e => ({ ...e, slug: "trung" })))).toThrow(/trùng slug/);
});
