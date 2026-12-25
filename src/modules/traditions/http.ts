import { withAdmin } from "../sites/admin-http";
import { deleteInput, invalid, object, text, uuid } from "../sites/admin-input";
import { withStorage } from "../media/r2";
import { detail, publish, remove } from "./service";
import { editionInput } from "./input";

export function requestEdition(request: Request, key?: string) {
  return withAdmin(request, async (db, headers) => {
    const id = key === undefined ? undefined : uuid(key);
    if (request.method === "GET" || request.method === "HEAD") {
      const data = id ? await detail(db, id) : await db.traditionArticle.findMany({
        select: { id: true, title: true, slug: true, deletedAt: true, updatedAt: true },
        orderBy: { title: "asc" },
      });
      return Response.json({ data }, { headers });
    }
    const raw = await request.json().catch(() => invalid("body", "Dữ liệu JSON không hợp lệ."));
    if (id && request.method === "DELETE") {
      deleteInput(raw);
      const remaining = await withStorage(storage => remove(db, id, storage));
      return Response.json({ data: { remaining } }, { status: remaining ? 202 : 200, headers });
    }
    const { version, edition } = object(raw, ["version", "edition"], "body");
    const data = await publish(db, editionInput(edition), id ? { id, version: text(version, "version") } : undefined);
    return Response.json({ data }, { headers, status: id ? 200 : 201 });
  });
}
