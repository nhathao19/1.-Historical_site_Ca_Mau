import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createClient } from "../src/server/persistence/prisma";
import { verifyCommunes } from "../src/modules/communes/commune-import";
import { readSnapshot, validateSnapshot } from "../src/modules/communes/boundary-validation";
import { localUrl } from "./local-db";

const port = 43103;
async function start() {
  const snapshot = readSnapshot();
  const expected = validateSnapshot(snapshot);
  const db = createClient(localUrl());
  const { manifest, bytes, notice } = snapshot;
  const files = new Map<string, [string, Buffer]>([
    ["/", ["text/html", readFileSync("scripts/map/index.html")]],
    ["/check.mjs", ["text/javascript", readFileSync("scripts/map/check.mjs")]],
    ["/geo/" + manifest.normalizedFile, ["application/geo+json", bytes]],
    ["/geo/manifest.json", ["application/json", Buffer.from(JSON.stringify(manifest))]],
    ["/geo/LICENSE-thanglequoc.txt", ["text/plain", notice]],
  ]);
  for (const name of ["maplibre-gl.mjs", "maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs", "maplibre-gl.css"]) {
    files.set("/" + name, [name.endsWith("css") ? "text/css" : "text/javascript",
      readFileSync("node_modules/maplibre-gl/dist/" + name)]);
  }
  await verifyCommunes(db, expected);
  createServer(async (req, res) => {
    const path = req.url?.split("?")[0] ?? "";
    if (req.headers.host !== "127.0.0.1:" + port || req.method !== "GET") {
      res.writeHead(403).end();
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    try {
      if (path === "/catalog") {
        const rows = await db.commune.findMany({
          where: { isActive: true },
          select: { id: true, sourceCode: true, name: true, boundaryVersion: true,
            _count: { select: { sites: { where: { deletedAt: null } } } } },
        });
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(rows));
        return;
      }
      const file = files.get(path);
      if (!file) return void res.writeHead(404).end();
      res.writeHead(200, { "Content-Type": file[0] + "; charset=utf-8" }).end(file[1]);
    } catch {
      res.writeHead(500).end();
    }
  }).listen(port, "127.0.0.1", () => console.log("A-03 http://127.0.0.1:" + port));
}

start().catch(() => {
  console.error("Kiểm tra lại DB dev và snapshot bằng communes:verify");
  process.exit(1);
});
