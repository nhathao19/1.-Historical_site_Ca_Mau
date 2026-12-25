import { readFileSync } from "node:fs";
import { mapLabels } from "../../src/modules/learning/map-labels";
import { expect, test } from "vitest";
import { fold, match, Mismatch, safeMedia, version, type Boundaries } from "../../src/modules/learning/catalog";

function snapshot() {
  const geo: Boundaries = JSON.parse(readFileSync("public/geo/" + version + ".geojson", "utf8"));
  const rows = geo.features.map(({ properties }) => ({
    sourceCode: properties.code, id: properties.code, name: properties.name, slug: "slug-" + properties.code,
    publishedSiteCount: 0, boundaryVersion: version,
  }));
  return { geo, rows };
}

test("join by exact codes independent of row order, with multipart features", () => {
  const { rows, geo } = snapshot();
  expect(match(rows.reverse(), geo).rows).toHaveLength(64);
  expect(fold("  Xã ĐẤT MŨI ")).toBe("xa dat mui");
  expect(fold("Phường Bạc Liêu")).toBe("phuong bac lieu");
});

test("fold normalizes Vietnamese diacritics, case, NFD, đ/d, and collapses internal whitespace", () => {
  expect(fold("  Xã   ĐẤT\t\tMŨI  ")).toBe("xa dat mui");
  expect(fold("Phường\u00a0\u00a0Bạc\n\tLiêu")).toBe("phuong bac lieu");
  expect(fold("Đầm   Dơi")).toBe("dam doi");
  expect(fold("Xã\tĐất\u0301   Mũi".normalize("NFD"))).toBe("xa dat mui");
  expect(fold("   ")).toBe("");
});

test.each(["row", "duplicate", "code", "version", "name", "feature", "island", "count"])("block mismatch %s", issue => {
  const { rows, geo } = snapshot();
  if (issue === "row") rows.pop();
  if (issue === "duplicate") rows[0].sourceCode = rows[1].sourceCode;
  if (issue === "code") rows[0].sourceCode = "0" + rows[0].sourceCode;
  if (issue === "version") rows[0].boundaryVersion = "v0";
  if (issue === "name") rows[0].name = rows[1].name;
  if (issue === "feature") geo.features[0] = geo.features[1];
  if (issue === "island") geo.features.find(f => f.geometry.type === "MultiPolygon")!.geometry.coordinates.pop();
  if (issue === "count") rows[0].publishedSiteCount = -1;
  expect(() => match(rows, geo)).toThrow(Mismatch);
});

test("accept only HTTPS media without credentials", () => {
  expect(safeMedia("https://fixture.invalid/a")).toBe("https://fixture.invalid/a");
  for (const url of [null, "/local", "https://user@fixture.invalid", "data:text/plain,abc", "http://fixture.invalid"]) {
    expect(safeMedia(url)).toBeNull();
  }
});

test("labels follow published sites and education resources, not a fixed landmark list", () => {
  const { rows, geo } = snapshot();
  const published = ["31825", "32104", "31942", "31894", "32134"];
  for (const row of rows) row.publishedSiteCount = published.includes(row.sourceCode) ? 1 : 0;
  const result = mapLabels({ rows, geo });
  expect(result.filter(x => x.content).map(x => x.row.sourceCode).sort()).toEqual([...published, "32025"].sort());
  expect(result.find(x => x.row.sourceCode === "32248")?.content).toBe(false);
  expect(result.every(x => x.point.every(Number.isFinite))).toBe(true);
  rows.find(row => row.sourceCode === "32047")!.publishedSiteCount = 1;
  expect(mapLabels({ rows, geo }).find(x => x.row.sourceCode === "32047")?.content).toBe(true);
});
