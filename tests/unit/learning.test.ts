import { readFileSync } from "node:fs";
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
