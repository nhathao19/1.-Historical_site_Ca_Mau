import { invalid, object, SiteError, text, uuid } from "../sites/admin-input";

const types = { IMAGE: ["image/jpeg", "image/png", "image/webp"], VIDEO: ["video/mp4", "video/webm"] };

export function allowed(type: keyof typeof types, mime: string) {
  return types[type].includes(mime);
}

export function unavailable() {
  return new SiteError(503, "STORAGE_UNAVAILABLE", "Dịch vụ lưu trữ chưa sẵn sàng. Vui lòng thử lại sau.");
}

function alt(value: unknown) {
  return value == null ? null : text(value, "altText", 500);
}

export function intentInput(raw: unknown) {
  const { siteId, fileName, mediaType, mimeType, sizeBytes, altText } =
    object(raw, ["siteId", "fileName", "mediaType", "mimeType", "sizeBytes", "altText"], "body");
  const id = uuid(siteId, "siteId");
  if (fileName !== undefined) {
    const name = text(fileName, "fileName", 255);
    if (!name || name === "." || name === ".." || /[\\/:]|\p{Cc}/u.test(String(fileName))) {
      invalid("fileName", "Tên tệp không hợp lệ.");
    }
  }
  if (!mediaType || !mimeType) invalid("mediaType", "Vui lòng cung cấp loại tệp và MIME.");
  if ((mediaType !== "IMAGE" && mediaType !== "VIDEO") ||
      typeof mimeType !== "string" || !allowed(mediaType, mimeType)) {
    throw new SiteError(415, "UNSUPPORTED_MEDIA_TYPE", "Định dạng tệp không được hỗ trợ.");
  }
  if (typeof sizeBytes !== "number" || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
    invalid("sizeBytes", "Kích thước tệp phải là số nguyên dương.");
  }
  const limit = mediaType === "IMAGE" ? process.env.MEDIA_IMAGE_MAX_BYTES : process.env.MEDIA_VIDEO_MAX_BYTES;
  if (!limit || !/^[1-9]\d*$/.test(limit) || !Number.isSafeInteger(Number(limit))) throw unavailable();
  if (sizeBytes > Number(limit)) throw new SiteError(413, "FILE_TOO_LARGE", "Tệp vượt giới hạn kỹ thuật cho phép.");
  return { siteId: id, mediaType, mimeType, sizeBytes, altText: alt(altText) } as const;
}

export function mediaPatch(raw: unknown) {
  const data = object(raw, ["altText", "displayOrder"], "body");
  if (!Object.keys(data).length) invalid("body", "Vui lòng cung cấp thông tin cần sửa.");
  const order = data.displayOrder;
  if (order !== undefined && (typeof order !== "number" || !Number.isInteger(order) || order < 0 || order > 2147483647)) {
    invalid("displayOrder", "Thứ tự hiển thị phải là số nguyên không âm hợp lệ.");
  }
  return { altText: data.altText === undefined ? undefined : alt(data.altText), displayOrder: order };
}
