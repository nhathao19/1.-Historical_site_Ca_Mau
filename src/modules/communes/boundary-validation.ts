import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

export const version = "ca-mau-2026.10.8-v1";
const digest = "94387c3e833a9eec2193f5c60c3824597e891b276502c26a958a3880891a374a";
const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

export function readSnapshot() {
  return {
    manifest: JSON.parse(readFileSync("public/geo/manifest.json", "utf8")),
    bytes: readFileSync("public/geo/" + version + ".geojson"),
    reference: readFileSync("data/references/doi-chieu-64-don-vi.csv"),
    notice: readFileSync("public/geo/LICENSE-thanglequoc.txt"),
  };
}

type Boundaries = FeatureCollection<Polygon | MultiPolygon, { code: string; name: string }>;
export function validateFeatures(data: Boundaries, csv: string) {
  assert(data.type === "FeatureCollection" && data.features.length === 64, "Cần 64 feature");
  // The pinned PM export has ten simple columns, with no quoted fields.
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/);
  assert(header === "index,officialCode,officialName,sourceCode,sourceName,geometryType,polygonCount,coordinateCount,duplicateAdjacentPoints,match" && lines.length === 64, "CSV sai cấu trúc");
  const reference = new Map(lines.map(line => {
    const cells = line.split(",");
    const [, code, name, sourceCode, sourceName, type, count, points, duplicates, result] = cells;
    assert(cells.length === 10 && code === sourceCode && name === sourceName && result === "MATCH", "CSV sai mã hoặc tên");
    return [code, { name, type, count: Number(count), points: Number(points) - Number(duplicates) }];
  }));
  assert.equal(reference.size, 64, "CSV trùng mã");
  let parts = 0, multi = 0;
  const rows = data.features.map(({ type, properties, geometry, id }) => {
    const { code, name } = properties;
    assert(type === "Feature" && typeof code === "string" && /^\d{5}$/.test(code) && id === code, "Mã feature không hợp lệ");
    const ref = reference.get(code);
    assert(ref && ref.name === name, "Mã trùng, ngoài phạm vi hoặc sai tên " + code);
    reference.delete(code);
    assert(geometry.type === ref.type && ["Polygon", "MultiPolygon"].includes(geometry.type), "Sai loại hình học " + code);
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    assert(polygons.length === ref.count, "Sai số phần " + code);
    parts += polygons.length;
    if (geometry.type === "MultiPolygon") multi++;
    let points = 0;
    for (const polygon of polygons) {
      assert(polygon.length > 0, "Thiếu vòng ngoài");
      for (const [i, ring] of polygon.entries()) {
        assert(ring.length >= 4, "Vòng quá ngắn");
        assert.deepEqual(ring[0], ring.at(-1), "Vòng chưa đóng");
        points += ring.length;
        let area = 0;
        for (const [j, p] of ring.entries()) {
          const [x, y] = p;
          assert(p.length === 2 && p.every(Number.isFinite) && x >= 104.522279 && x <= 105.860459 && y >= 8.380348 && y <= 9.637433, "Sai tọa độ " + code);
          if (!j) continue;
          const [a, b] = ring[j - 1];
          assert(a !== x || b !== y, "Điểm lặp " + code);
          area += a * y - b * x;
        }
        assert(i === 0 ? area > 0 : area < 0, "Sai chiều vòng " + code);
      }
    }
    assert(points === ref.points, "Sai số tọa độ " + code);
    const slug = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replace(/[^a-z0-9]+/g, "-");
    return { sourceCode: code, name, slug, boundaryVersion: version, provinceName: "Cà Mau", isActive: true };
  });
  assert.equal(reference.size, 0, "Thiếu mã CSV");
  assert(parts === 88 && multi === 5, "Sai phạm vi hình học");
  assert(rows.filter(r => r.name.startsWith("Xã ")).length === 55 &&
    rows.filter(r => r.name.startsWith("Phường ")).length === 9, "Sai cơ cấu xã/phường");
  return rows;
}

export function validateSnapshot(input = readSnapshot()) {
  const { manifest: m, bytes, reference, notice } = input;
  assert(m.boundaryVersion === version && m.normalizedFile === version + ".geojson" &&
    m.sourceVersion === "2026.10.8" && m.provinceCode === "96" && m.provinceName === "Cà Mau" &&
    m.source === "tinhthanhpho.com" && m.sourceUrl === "https://tinhthanhpho.com/data/wards-96.geojson" &&
    m.sourceSha256 === "13d95d5d63366ac6d527adcbe2b681255b608a772df5d93eda8fecabaec8c2b1" &&
    m.downloadedAt === "2026-12-24T01:02:32Z" && m.codeField === "properties.code" &&
    m.nameField === "properties.name" && m.featureCount === 64 && m.geometryParts === 88 &&
    m.geometryTypes.Polygon === 59 && m.geometryTypes.MultiPolygon === 5, "Manifest sai phiên bản hoặc phạm vi");
  assert(m.normalizedSha256 === digest && hash(bytes) === digest && m.normalizedBytes === bytes.length, "SHA-256 GeoJSON sai");
  assert(hash(reference) === "e0a22c7c2093a4367f30e3aab5bb96d54d941a27b8fcefe3bc94a9b3f2a69965", "SHA-256 CSV sai");
  assert(m.licenseURL === "https://creativecommons.org/licenses/by/4.0/" && m.license === "CC BY 4.0" &&
    m.sourceLicenseNotice === "LICENSE-thanglequoc.txt" && hash(notice) === "0173d3551f805ee7fabad1948b1219e79dca42f5f93a1b07d4f9a12f9cbfb8da", "Sai giấy phép");
  const data = JSON.parse(bytes.toString("utf8"));
  assert(data.metadata.data_version === m.sourceVersion && data.metadata.dataset === "wards-96", "Sai metadata");
  return validateFeatures(data, reference.toString("utf8"));
}

export type Snapshot = ReturnType<typeof validateSnapshot>;
