import { expect, it } from "vitest";
import { readSnapshot, validateSnapshot, validateFeatures } from "../../src/modules/communes/boundary-validation";
import { planImport } from "../../src/modules/communes/commune-import";

const source = readSnapshot();
const csv = source.reference.toString();
const rows = validateSnapshot(source);
const dbRow = { ...rows[0], id: "test", createdAt: new Date(), updatedAt: new Date() };

it("matches official names and derives Vietnamese slugs", () => {
  expect(rows).toHaveLength(64);
  expect(rows[0].slug).toBe("phuong-bac-lieu");
  expect(rows.at(-1)?.slug).toBe("xa-dat-mui");
});

it("rejects checksum, CSV, license and version changes", () => {
  for (const key of ["reference", "notice", "bytes"] as const) {
    expect(() => validateSnapshot({ ...source, [key]: Buffer.alloc(0) })).toThrow();
  }
  for (const key of ["boundaryVersion", "normalizedSha256", "sourceSha256", "licenseURL"]) {
    expect(() => validateSnapshot({ ...source, manifest: { ...source.manifest, [key]: "bad" } })).toThrow();
  }
});

it.each(["missing", "duplicate", "extra", "name", "number", "island", "reversed", "point"])("rejects %s", problem => {
  const data = JSON.parse(source.bytes.toString());
  const f = data.features;
  if (problem === "missing") f.pop();
  if (problem === "duplicate") f[1] = f[0];
  if (problem === "extra") f[0].id = f[0].properties.code = "99999";
  if (problem === "name") f[0].properties.name = "Sai";
  if (problem === "number") f[0].id = f[0].properties.code = 31825;
  if (problem === "island") f.at(-1).geometry.coordinates.pop();
  const ring = f[0].geometry.coordinates[0];
  if (problem === "reversed") ring.reverse();
  if (problem === "point") ring[2] = ring[1];
  expect(() => validateFeatures(data, csv)).toThrow();
});

it("guards existing codes and versions", () => {
  expect(() => planImport(rows, [{ ...dbRow, sourceCode: "00000" }])).toThrow(/snapshot/);
  expect(() => planImport(rows, [{ ...dbRow, boundaryVersion: "foreign" }])).toThrow(/snapshot/);
});

it("retains an old slug, uses a stable suffix and rejects a second collision", () => {
  const old = { ...dbRow, slug: rows[1].slug };
  const plan = planImport(rows, [old]);
  expect(plan[0].slug).toBe(old.slug);
  expect(plan[1].slug).toBe(old.slug + "-" + rows[1].sourceCode);
  expect(() => planImport(rows, [old, { ...dbRow, ...rows[2], slug: plan[1].slug }])).toThrow(/slug/);
});
