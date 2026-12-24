"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Map as MapLibre } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Boundaries, Catalog, Commune } from "./catalog";
import { Icon } from "./shell";

// Label a few landmarks in this snapshot without requesting a remote glyph service.
const labels: Record<string, [number, number]> = {
  "31825": [105.7085, 9.289412], "31843": [105.446, 9.54], "32047": [104.89, 9.44],
  "32002": [105.17, 9.23], "32152": [105.20, 8.95], "32248": [104.805125, 8.6448915],
};

function extent(geo: Boundaries, code?: string): [number, number, number, number] {
  let west = 180, south = 90, east = -180, north = -90;
  for (const { properties, geometry } of geo.features) {
    if (code && properties.code !== code) continue;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    for (const [ring] of polygons) for (const [x, y] of ring) {
      west = Math.min(west, x); south = Math.min(south, y);
      east = Math.max(east, x); north = Math.max(north, y);
    }
  }
  return [west, south, east, north];
}

export function BoundaryMap({ data, current, choose }: {
  data: Catalog; current?: Commune; choose: (commune: Commune) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const select = useEffectEvent(choose);
  const code = current?.sourceCode;
  useEffect(() => {
    const node = host.current!;
    let disposed = false;
    let map: MapLibre | undefined;
    let observer: ResizeObserver | undefined;
    const timer = setTimeout(fail, 20000);
    function dispose() {
      disposed = true;
      clearTimeout(timer);
      observer?.disconnect();
      mapRef.current = null;
      map?.remove();
      map = undefined;
    }
    function fail() {
      if (disposed) return;
      setState("error");
      dispose();
    }
    async function start() {
      if (!document.createElement("canvas").getContext("webgl2")) return fail();
      const lib = await import("maplibre-gl");
      if (disposed) return;
      lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
      const lookup = new Map(data.rows.map(row => [row.sourceCode, row]));
      const instance = new lib.Map({
        container: node, attributionControl: false, dragRotate: false, pitchWithRotate: false,
        maxZoom: 15, minZoom: 5, renderWorldCopies: false,
        bounds: extent(data.geo), fitBoundsOptions: { padding: 30 },
        locale: { "Map.Title": "Bản đồ xã, phường Cà Mau" },
        style: {
          version: 8, sources: { areas: { type: "geojson", data: data.geo, tolerance: 0, promoteId: "code" } },
          layers: [
            { id: "land", type: "fill", source: "areas", paint: {
              "fill-color": ["case", ["boolean", ["feature-state", "hover"], false], "#edbc80",
                ["match", ["%", ["to-number", ["get", "code"]], 5], 0, "#92b493", 1, "#aec39b",
                  2, "#7da790", 3, "#c1cf9a", "#94b99e"]],
            } },
            { id: "lines", type: "line", source: "areas", paint: { "line-color": "#fdfbea", "line-width": 1.35 } },
            { id: "selected", type: "fill", source: "areas", filter: ["==", "code", ""],
              paint: { "fill-color": "#d9794f" } },
            { id: "edge", type: "line", source: "areas", filter: ["==", "code", ""],
              paint: { "line-color": "#943f24", "line-width": 2 } },
          ],
        },
      });
      map = mapRef.current = instance;
      instance.touchZoomRotate.disableRotation();
      instance.on("error", fail);
      instance.on("webglcontextlost", fail);
      instance.once("idle", () => {
        if (disposed) return;
        if (!instance.queryRenderedFeatures({ layers: ["land"] }).length) return fail();
        clearTimeout(timer);
        setState("ready");
      });
      for (const [id, coord] of Object.entries(labels)) {
        const tag = document.createElement("span");
        tag.className = "mapName";
        tag.textContent = lookup.get(id)?.name.replace(/^(Xã|Phường) /, "") ?? "";
        tag.setAttribute("aria-hidden", "true");
        new lib.Marker({ element: tag, anchor: "bottom" }).setLngLat(coord).addTo(instance);
      }
      let hover: string | undefined;
      const hoverAt = (value?: string) => {
        if (value === hover) return;
        if (hover) instance.removeFeatureState({ source: "areas", id: hover }, "hover");
        hover = value;
        if (value) instance.setFeatureState({ source: "areas", id: value }, { hover: true });
        instance.getCanvas().style.cursor = value ? "pointer" : "";
      };
      instance.on("mousemove", "land", e => hoverAt(e.features?.[0]?.properties.code));
      instance.on("mouseleave", "land", () => hoverAt());
      instance.on("click", e => {
        const { x, y } = e.point;
        const layers = ["land"];
        // Small offshore parts can occupy only a few pixels at province scale.
        const feature = instance.queryRenderedFeatures(e.point, { layers })[0] ??
          instance.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]], { layers })[0];
        const row = lookup.get(feature?.properties.code);
        if (row) select(row);
      });
      observer = new ResizeObserver(() => { if (!disposed) instance.resize(); });
      observer.observe(node);
    }
    start().catch(fail);
    return dispose;
  }, [data, attempt]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || state !== "ready") return;
    const node = map.getContainer();
    node.setAttribute("aria-busy", "true");
    const settled = () => {
      if (!code || map.queryRenderedFeatures({ layers: ["selected"] }).length) node.setAttribute("aria-busy", "false");
    };
    map.once("idle", settled);
    for (const layer of ["selected", "edge"]) map.setFilter(layer, ["==", "code", code ?? ""]);
    map.fitBounds(extent(data.geo, code), { padding: code ? 57 : 30, duration: 0, maxZoom: 13 });
    return () => { map.off("idle", settled); };
  }, [data, code, state]);

  return <section className="atlas" aria-label="Bản đồ địa giới Cà Mau" data-state={state}>
    <div ref={host} className="mapHost"/>
    {state === "ready" ? <>
      <div className="mapBadge"><Icon name="map"/>{current?.name ?? "64 xã, phường"}</div>
      <div className="zoom">
        <button aria-label="Phóng to" onClick={() => mapRef.current?.zoomIn()}><Icon name="plus"/></button>
        <button aria-label="Thu nhỏ" onClick={() => mapRef.current?.zoomOut()}><Icon name="minus"/></button>
        <button aria-label="Xem toàn tỉnh" onClick={() => mapRef.current?.fitBounds(extent(data.geo),
          { padding: 30, duration: 0 })}><Icon name="center"/></button>
      </div>
      <div className="north" aria-hidden="true">B<svg width="26" height="34" viewBox="0 0 26 34">
        <path fill="currentColor" d="M13 0 25 32 13 24 1 32Z"/><path fill="#fff5de" d="m13 5 9 23-9-6Z"/>
      </svg></div>
    </> : <div className="notice" role="status">{state === "loading" ? "Đang vẽ bản đồ…" : <>
      <strong>Không thể hiển thị bản đồ.</strong><p>Hãy chọn xã, phường trong danh sách hoặc kiểm tra WebGL.</p>
      <button className="action" onClick={() => { setState("loading"); setAttempt(n => n + 1); }}>Thử lại</button>
    </>}</div>}
    <div className="credit">Ranh giới tham khảo · <a href="https://tinhthanhpho.com/data/wards-96.geojson">tinhthanhpho.com</a>
      {" · "}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
      {" · "}<a href="/geo/LICENSE-thanglequoc.txt">MIT</a>{" · "}<a href="/geo/manifest.json">Đã chuẩn hóa</a>
    </div>
  </section>;
}
