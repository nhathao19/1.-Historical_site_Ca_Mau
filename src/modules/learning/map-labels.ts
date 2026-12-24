import type { Catalog, Commune } from "./catalog";

type Point = [number, number];

// Educational content is associated only with the administrative area, not a facility.
export function hasTraditionReadings(row: Pick<Commune, "sourceCode">) {
  return row.sourceCode === "32025";
}

// Use a point on the widest interior scanline of a public administrative polygon.
// Choose the largest part of a multipolygon, not an isolated offshore fragment.
export function areaLabelPoint(geometry: Catalog["geo"]["features"][number]["geometry"]): Point {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const area = (ring: number[][]) => Math.abs(ring.reduce((sum, p, i) => {
    const next = ring[(i + 1) % ring.length];
    return sum + p[0] * next[1] - next[0] * p[1];
  }, 0));
  const polygon = [...polygons].sort((a, b) => area(b[0]) - area(a[0]))[0];
  const ys = polygon[0].map(p => p[1]);
  const south = Math.min(...ys), north = Math.max(...ys);
  let best = -1, point: Point = [polygon[0][0][0], polygon[0][0][1]];
  for (const portion of [0.5, 0.25, 0.75, 0.375, 0.625]) {
    const y = south + (north - south) * portion;
    const xs: number[] = [];
    for (const ring of polygon) for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] > best) {
        best = xs[i + 1] - xs[i];
        point = [(xs[i] + xs[i + 1]) / 2, y];
      }
    }
  }
  return point;
}

// Retain two geographic orientation labels; keep historical reference anchors unchanged.
const reference: Record<string, Point> = {
  "31825": [105.7085, 9.289412], "32248": [104.805125, 8.6448915],
};
export function mapLabels(data: Catalog) {
  const areas = new Map(data.geo.features.map(feature => [feature.properties.code, feature.geometry]));
  return data.rows.flatMap(row => {
    const content = row.publishedSiteCount > 0 || hasTraditionReadings(row);
    const geometry = areas.get(row.sourceCode);
    if (!geometry || (!content && !reference[row.sourceCode])) return [];
    return [{ row, content, point: reference[row.sourceCode] ?? areaLabelPoint(geometry) }];
  });
}
