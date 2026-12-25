import { demoKey, localMode, localPublic } from "../media/delivery";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

export type Commune = {
  id: string; sourceCode: string; boundaryVersion: string; name: string; slug: string; publishedSiteCount: number;
};
export type Boundaries = FeatureCollection<Polygon | MultiPolygon, { code: string; name: string }>;
export type Catalog = { rows: Commune[]; geo: Boundaries };
export type Card = { id: string; name: string; slug: string; introduction: string | null; coverImageUrl: string | null };
export type SiteList = { commune: Pick<Commune, "id" | "name" | "slug">; items: Card[]; nextCursor: string | null };
export type Site = Omit<Card, "coverImageUrl"> & {
  commune: Pick<Commune, "name" | "slug">;
  article?: import("../sites/article").Article;
  address: string | null; educationalValue: string | null;
  milestones: { id: string; sortOrder: number; dateLabel: string | null; title: string; description: string | null }[];
  media: { id: string; type: "IMAGE" | "VIDEO"; url: string; altText: string | null; displayOrder: number }[];
};

export const version = "ca-mau-2026.10.8-v1";
export class Mismatch extends Error {}
export class Missing extends Error {}

export async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (res.status === 404) throw new Missing();
  if (!res.ok) throw Error();
  return res.json();
}

export function match(rows: Commune[], geo: Boundaries): Catalog {
  if (!Array.isArray(rows) || rows.length !== 64 || geo?.type !== "FeatureCollection" ||
      geo.features?.length !== 64 || new Set(rows.map(r => r.id)).size !== 64 ||
      new Set(rows.map(r => r.slug)).size !== 64) throw new Mismatch();
  const remaining = new Map(rows.map(row => [row.sourceCode, row]));
  let parts = 0;
  for (const { properties, geometry } of geo.features) {
    const code = properties?.code;
    const row = remaining.get(code);
    if (typeof code !== "string" || !code || !row || row.boundaryVersion !== version ||
        !row.id || !row.name || row.name !== properties.name || !row.slug ||
        !Number.isSafeInteger(row.publishedSiteCount) || row.publishedSiteCount < 0 ||
        !geometry?.coordinates?.length || !["Polygon", "MultiPolygon"].includes(geometry.type)) throw new Mismatch();
    parts += geometry.type === "Polygon" ? 1 : geometry.coordinates.length;
    remaining.delete(code);
  }
  if (parts !== 88 || remaining.size) throw new Mismatch();
  return { rows, geo };
}

export async function catalog(signal: AbortSignal) {
  const [manifest, data] = await Promise.all([
    read<{ normalizedFile: string; boundaryVersion: string }>("/geo/manifest.json", signal),
    read<{ data: Commune[] }>("/api/communes", signal),
  ]);
  if (manifest.boundaryVersion !== version || manifest.normalizedFile !== version + ".geojson") throw new Mismatch();
  return match(data.data, await read<Boundaries>("/geo/" + manifest.normalizedFile, signal));
}

export function fold(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

export function safeMedia(value: string | null) {
  if (!value) return null;
  const mode = localMode();
  if (mode !== "off") {
    return mode === "local" && value.startsWith(localPublic) && demoKey(value.slice(localPublic.length))
      ? value : null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
