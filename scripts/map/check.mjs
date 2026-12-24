import { Map as MapLibre, NavigationControl } from "./maplibre-gl.mjs";

const state = document.querySelector("#state");
const selected = document.querySelector("#selected");
const fail = () => {
  state.textContent = "Không thể tải hoặc đối chiếu bản đồ.";
  selected.textContent = "";
};
async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw Error();
  return res.json();
}
async function check() {
  const [manifest, catalog] = await Promise.all([json("/geo/manifest.json"), json("/catalog")]);
  if (manifest.boundaryVersion !== "ca-mau-2026.10.8-v1" ||
      manifest.normalizedFile !== manifest.boundaryVersion + ".geojson") throw Error();
  const data = await json("/geo/" + manifest.normalizedFile);
  const communes = new Map(catalog.map(row => [row.sourceCode, row]));
  const codes = new Set(data.features.map(f => f.properties.code));
  if (catalog.length !== 64 || communes.size !== 64 || codes.size !== 64 || data.features.length !== 64 ||
      !data.features.every(f => {
        const row = communes.get(f.properties.code);
        return row?.boundaryVersion === manifest.boundaryVersion && row.name === f.properties.name;
      })) throw Error();

  const map = new MapLibre({
    container: "map", attributionControl: false,
    bounds: [[104.522279, 8.380348], [105.860459, 9.637433]],
    fitBoundsOptions: { padding: 22 },
    style: {
      version: 8, sources: { communes: { type: "geojson", data, tolerance: 0 } },
      layers: [
        { id: "land", type: "fill", source: "communes", paint: { "fill-color": "#87c7ae" } },
        { id: "selected", type: "fill", source: "communes", filter: ["==", "code", ""],
          paint: { "fill-color": "#f3b348" } },
        { id: "borders", type: "line", source: "communes",
          paint: { "line-color": "#205f5b", "line-width": 1 } },
      ],
    },
  });
  map.addControl(new NavigationControl());
  map.on("error", fail);
  map.once("idle", () => {
    if (!state.textContent.startsWith("Đang")) return;
    if (!map.queryRenderedFeatures({ layers: ["land"] }).length) return fail();
    state.textContent = "64 xã, phường · Chọn một vùng";
    window.checkMap = map;
  });
  map.on("click", "land", event => {
    const row = communes.get(event.features[0].properties.code);
    if (!row || row.boundaryVersion !== manifest.boundaryVersion) return fail();
    map.setFilter("selected", ["==", "code", row.sourceCode]);
    selected.dataset.uuid = row.id;
    selected.textContent = row.name + " · " + row.sourceCode + " · " +
      (row._count.sites ? row._count.sites + " di tích" : "Chưa có di tích");
  });
}
check().catch(fail);
