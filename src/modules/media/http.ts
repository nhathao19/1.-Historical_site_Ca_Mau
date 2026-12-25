import { deleteInput, invalid, object, SiteError, uuid } from "../sites/admin-input";
import { withAdmin } from "../sites/admin-http";
import { intentInput, mediaPatch } from "./input";
import { withStorage } from "./r2";
import { completeMedia, deleteMedia, issueIntent, patchMedia } from "./service";

const maxJsonBytes = 8192;
function tooLarge() {
  return new SiteError(413, "VALIDATION_ERROR", "Dữ liệu JSON vượt giới hạn. Vui lòng tải tệp trực tiếp.");
}

export async function mediaBody(request: Request): Promise<unknown> {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maxJsonBytes)) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return {};
  const bytes = new Uint8Array(maxJsonBytes);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > bytes.length) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      bytes.set(value, size);
      size += value.length;
    }
    return size ? JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))) : {};
  } catch (error) {
    if (error instanceof SiteError) throw error;
    invalid("body", "Vui lòng gửi dữ liệu JSON hợp lệ.");
  } finally { reader.releaseLock(); }
}

export function mediaRequest(request: Request, mediaId?: string, tradition?: string) {
  return withAdmin(request, async (db, headers) => {
    const body = await mediaBody(request);
    const traditionId = tradition === undefined ? undefined : uuid(tradition);
    if (request.method === "POST" && mediaId === undefined) {
      const input = traditionId ? traditionIntent(body, traditionId) : intentInput(body);
      const result = await withStorage(storage => issueIntent(db, input, storage));
      return Response.json(result, { status: 201, headers });
    }
    const id = uuid(mediaId);
    if (request.method === "PATCH") {
      return Response.json(await patchMedia(db, id, mediaPatch(body), traditionId), { headers });
    }
    deleteInput(body);
    if (request.method === "POST") {
      return Response.json(await withStorage(storage => completeMedia(db, id, storage, traditionId)), { headers });
    }
    if (request.method === "DELETE") {
      const result = await withStorage(storage => deleteMedia(db, id, storage, traditionId));
      return Response.json(result.body, { status: result.status, headers });
    }
    throw new SiteError(405, "FORBIDDEN", "Phương thức không được hỗ trợ.");
  });
}

function traditionIntent(body: unknown, traditionId: string) {
  const fields = object(body, ["fileName", "mediaType", "mimeType", "sizeBytes", "altText"], "body");
  const { siteId, ...file } = intentInput({ ...fields, siteId: traditionId });
  return { ...file, traditionId: siteId };
}
