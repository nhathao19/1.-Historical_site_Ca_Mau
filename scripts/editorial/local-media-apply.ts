import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, sep } from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import config from "../../local-r2/wrangler.json";
import type { PrismaClient } from "../../src/generated/prisma/client";
import { demoKey, localBucket, localMode, localPublic, localRoot } from "../../src/modules/media/delivery";
import { lifetimeSeconds } from "../../src/modules/media/storage";
import { articleInput, patchInput } from "../../src/modules/sites/admin-input";
import { patchSiteIn } from "../../src/modules/sites/admin-sites";
import { editionInput } from "../../src/modules/traditions/input";
import { publishIn } from "../../src/modules/traditions/service";
import { createClient } from "../../src/server/persistence/prisma";
import { devName, targetUrl } from "../auth-target";
import {
  APPROVED_PLAN_HASH,
  applyPlanCore,
  assertLocalDevTxGuard,
  checkMigrationPrerequisites,
  DEV_DB_NAME,
  type Tx,
} from "./apply-core";
import { assertSafeRelativePath, BackupManifestError, verifyBackupManifest, type VerifiedBackupSummary } from "./backup-manifest";
import { expansion, type Expansion } from "./expansion";

const SHA256_LOWER_RE = /^[a-f0-9]{64}$/;
const JPEG_MIME = "image/jpeg";
const APPROVED_PHOTO_COUNT = 8;

export class LocalMediaApplyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalMediaApplyError";
  }
}

export type HeadInfo = { bytes?: number; mime?: string } | null;

// Deliberately no delete method: this workflow never removes storage objects.
export interface LocalMediaStore {
  head(key: string): Promise<HeadInfo>;
  getBytes(key: string): Promise<Buffer | null>;
  putIfAbsent(key: string, bytes: Buffer, mimeType: string): Promise<{ status: "created" | "exists" }>;
  close?(): void;
}

export type LocalMediaOptions =
  | {
      mode: "dry-run";
      reviewRoot: string;
      planHash?: string;
      backupManifest?: string;
    }
  | {
      mode: "apply";
      reviewRoot: string;
      planHash: string;
      backupManifest: string;
      confirmation: string;
    };

export type MediaActionKind = "SKIP" | "WOULD_UPLOAD_AND_ATTACH" | "WOULD_ATTACH_EXISTING" | "UPLOADED_AND_ATTACHED" | "ATTACHED_EXISTING";

export type MediaActionReport = {
  slug: string;
  target: string;
  mediaId: string;
  objectKey: string;
  bytes: number;
  sha256: string;
  action: MediaActionKind;
};

export type LocalMediaResult = {
  mode: "dry-run" | "apply";
  database: typeof DEV_DB_NAME;
  bucket: typeof localBucket;
  planHash: string;
  backup?: VerifiedBackupSummary;
  actions: MediaActionReport[];
  counts: {
    total: number;
    skipped: number;
    uploaded: number;
    attached: number;
  };
};

export type LocalMediaDeps = {
  loadPlan?: (root: string) => Expansion;
  readLocalPhoto?: (reviewRoot: string, relPath: string) => Buffer;
  verifyBackup?: (manifestPath: string) => VerifiedBackupSummary;
  connect?: () => PrismaClient;
  createStore?: () => LocalMediaStore;
};

function sha256Lower(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex").toLowerCase();
}

export function deterministicMediaId(planHash: string, slug: string, target: string, photoSha256: string): string {
  const h = createHash("sha256")
    .update([planHash, slug, target, photoSha256.toLowerCase()].join("\0"))
    .digest("hex");
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-5" + h.slice(13, 16) + "-a" + h.slice(17, 20) + "-" + h.slice(20, 32);
}

export function assertLocalMediaEnv() {
  if (process.env.NODE_ENV !== "development") {
    throw new LocalMediaApplyError("local-media-apply chỉ cho phép chạy khi NODE_ENV=development.");
  }
  if (process.env.NEXT_PUBLIC_LOCAL_R2 !== "1" || localMode() !== "local") {
    throw new LocalMediaApplyError("Bắt buộc NEXT_PUBLIC_LOCAL_R2=1 và local mode hợp lệ.");
  }
  const forbidden = [
    "R2_ACCOUNT_ID",
    "R2_BUCKET",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "MEDIA_DELIVERY_ORIGIN",
  ];
  for (const name of forbidden) {
    if (process.env[name]) {
      throw new LocalMediaApplyError("Từ chối biến môi trường R2 cloud hoặc origin ngoài: " + name + ".");
    }
  }
  const binding = config.r2_buckets[0];
  if (
    binding?.remote !== false ||
    binding.bucket_name !== localBucket ||
    config.dev.ip !== "127.0.0.1" ||
    config.dev.port !== 8787
  ) {
    throw new LocalMediaApplyError("Cấu hình local-r2/wrangler.json không khớp local bucket ca-mau-demo trên 127.0.0.1:8787.");
  }
}

export function assertLocalObjectUrl(rawUrl: string, key: string, kind: "public" | "s3"): URL {
  if (!demoKey(key)) {
    throw new LocalMediaApplyError("Object key không hợp lệ: " + key + ".");
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new LocalMediaApplyError("URL đối tượng local không hợp lệ.");
  }
  if (parsed.protocol !== "http:" || parsed.host !== "127.0.0.1:8787" || parsed.username || parsed.password) {
    throw new LocalMediaApplyError("Từ chối URL ngoài hoặc không phải 127.0.0.1:8787.");
  }
  const expectedPath = kind === "public"
    ? "/cdn-cgi/local/r2/public/" + localBucket + "/" + key
    : "/cdn-cgi/local/r2/s3/" + localBucket + "/" + key;
  if (parsed.pathname !== expectedPath) {
    throw new LocalMediaApplyError("Đường dẫn bucket hoặc object key không khớp local R2.");
  }
  if (kind === "public" && (parsed.search || parsed.hash)) {
    throw new LocalMediaApplyError("URL public local không được chứa query hoặc hash.");
  }
  return parsed;
}

export function readVerifiedLocalPhoto(reviewRoot: string, relPath: string): Buffer {
  const safeRel = assertSafeRelativePath(relPath, "photo.path");
  if (isAbsolute(safeRel)) {
    throw new LocalMediaApplyError("Đường dẫn ảnh không được là đường dẫn tuyệt đối.");
  }
  const baseReal = realpathSync(reviewRoot);
  const segments = safeRel.split(sep);
  let current = baseReal;
  for (let i = 0; i < segments.length; i++) {
    current = join(current, segments[i]);
    const stat = lstatSync(current);
    if (stat.isSymbolicLink()) {
      throw new LocalMediaApplyError("Từ chối symlink trong tệp ảnh reviewed.");
    }
    const isLast = i === segments.length - 1;
    if (!isLast && !stat.isDirectory()) {
      throw new LocalMediaApplyError("Thư mục ảnh reviewed không hợp lệ.");
    }
    if (isLast && !stat.isFile()) {
      throw new LocalMediaApplyError("Tệp ảnh reviewed phải là tệp thường.");
    }
  }
  const resolved = realpathSync(current);
  if (!resolved.startsWith(baseReal + sep)) {
    throw new LocalMediaApplyError("Đường dẫn ảnh vượt ngoài thư mục bản duyệt.");
  }
  return readFileSync(resolved);
}

function assertJpegBytes(bytes: Buffer, expectedSha256: string, expectedBytes: number, label: string) {
  if (bytes.length !== expectedBytes) {
    throw new LocalMediaApplyError("Kích thước ảnh không khớp manifest: " + label + ".");
  }
  if (bytes.length < 2 || bytes.readUInt16BE(0) !== 0xffd8) {
    throw new LocalMediaApplyError("Tệp ảnh không đúng định dạng JPEG: " + label + ".");
  }
  const actualSha = sha256Lower(bytes);
  if (actualSha !== expectedSha256.toLowerCase()) {
    throw new LocalMediaApplyError("SHA-256 ảnh không khớp bản duyệt: " + label + ".");
  }
}

export function createLocalR2Store(fetchImpl: typeof fetch = fetch): LocalMediaStore {
  assertLocalMediaEnv();
  const binding = config.r2_buckets[0];
  const client = new S3Client({
    region: "auto",
    endpoint: localRoot + "/s3",
    forcePathStyle: true,
    credentials: binding.local_dev.experimental_s3_credentials,
    requestChecksumCalculation: "WHEN_REQUIRED",
    maxAttempts: 2,
    requestHandler: { connectionTimeout: 3000, requestTimeout: 8000, throwOnRequestTimeout: true },
  });

  async function head(key: string): Promise<HeadInfo> {
    if (!demoKey(key)) throw new LocalMediaApplyError("Object key không hợp lệ.");
    try {
      const res = await client.send(new HeadObjectCommand({ Bucket: localBucket, Key: key }));
      return { bytes: res.ContentLength, mime: res.ContentType };
    } catch (error) {
      if (
        error instanceof Error &&
        ["NotFound", "NoSuchKey"].includes(error.name) &&
        "$metadata" in error &&
        (error.$metadata as { httpStatusCode?: number })?.httpStatusCode === 404
      ) {
        return null;
      }
      throw error;
    }
  }

  async function getBytes(key: string): Promise<Buffer | null> {
    const url = assertLocalObjectUrl(localPublic + key, key, "public");
    const res = await fetchImpl(url.href, { method: "GET", redirect: "error" });
    if (res.status === 404) return null;
    if (res.url && assertLocalObjectUrl(res.url, key, "public").href !== url.href) {
      throw new LocalMediaApplyError("Phản hồi GET local R2 bị chuyển hướng ngoài phạm vi.");
    }
    if (!res.ok) {
      throw new LocalMediaApplyError("Không thể đọc đối tượng local R2 (HTTP " + res.status + ").");
    }
    const contentType = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType && contentType !== JPEG_MIME) {
      throw new LocalMediaApplyError("MIME type đối tượng không phải image/jpeg.");
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async function putIfAbsent(key: string, bytes: Buffer, mimeType: string): Promise<{ status: "created" | "exists" }> {
    if (!demoKey(key)) throw new LocalMediaApplyError("Object key không hợp lệ.");
    if (mimeType !== JPEG_MIME) throw new LocalMediaApplyError("Chỉ chấp nhận MIME image/jpeg.");
    const put = new PutObjectCommand({
      Bucket: localBucket,
      Key: key,
      ContentType: mimeType,
      ContentLength: bytes.length,
      IfNoneMatch: "*",
    });
    const signed = await getSignedUrl(client, put, {
      expiresIn: lifetimeSeconds,
      signableHeaders: new Set(["content-type", "if-none-match", "content-length"]),
    });
    const url = assertLocalObjectUrl(signed, key, "s3");
    const res = await fetchImpl(url.href, {
      method: "PUT",
      headers: {
        "content-type": mimeType,
        "if-none-match": "*",
        "content-length": String(bytes.length),
      },
      body: new Uint8Array(bytes),
      redirect: "error",
    });
    if (res.status === 412) {
      return { status: "exists" };
    }
    if (!res.ok) {
      throw new LocalMediaApplyError("Tải lên local R2 thất bại (HTTP " + res.status + ").");
    }
    return { status: "created" };
  }

  return {
    head,
    getBytes,
    putIfAbsent,
    close: () => client.destroy(),
  };
}

function takeFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new LocalMediaApplyError("Thiếu giá trị cho tham số " + flag + ".");
  }
  return value;
}

export function parseLocalMediaArgs(args: string[]): LocalMediaOptions {
  let hasDryRun = false;
  let hasApply = false;
  let reviewRoot: string | undefined;
  let planHash: string | undefined;
  let backupManifest: string | undefined;
  let confirmation: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === "--dry-run") {
      if (hasDryRun) throw new LocalMediaApplyError("Trùng tham số --dry-run.");
      hasDryRun = true;
    } else if (token === "--apply") {
      if (hasApply) throw new LocalMediaApplyError("Trùng tham số --apply.");
      hasApply = true;
    } else if (token === "--review") {
      if (reviewRoot !== undefined) throw new LocalMediaApplyError("Trùng tham số --review.");
      reviewRoot = takeFlagValue(args, i, token);
      i++;
    } else if (token === "--plan-hash") {
      if (planHash !== undefined) throw new LocalMediaApplyError("Trùng tham số --plan-hash.");
      planHash = takeFlagValue(args, i, token);
      i++;
    } else if (token === "--backup-manifest") {
      if (backupManifest !== undefined) throw new LocalMediaApplyError("Trùng tham số --backup-manifest.");
      backupManifest = takeFlagValue(args, i, token);
      i++;
    } else if (token === "--confirm-local-apply") {
      if (confirmation !== undefined) throw new LocalMediaApplyError("Trùng tham số --confirm-local-apply.");
      confirmation = takeFlagValue(args, i, token);
      i++;
    } else {
      throw new LocalMediaApplyError("Tham số không hợp lệ hoặc không được phép.");
    }
  }

  if (hasDryRun && hasApply) {
    throw new LocalMediaApplyError("Không thể dùng đồng thời --dry-run và --apply.");
  }
  if (!reviewRoot) {
    throw new LocalMediaApplyError("Bắt buộc truyền --review <thư mục bản duyệt>.");
  }
  if (planHash !== undefined && !SHA256_LOWER_RE.test(planHash)) {
    throw new LocalMediaApplyError("Mã --plan-hash phải là SHA-256 hex chữ thường 64 ký tự.");
  }

  if (hasApply) {
    if (!planHash) throw new LocalMediaApplyError("Chế độ --apply bắt buộc có --plan-hash.");
    if (planHash !== APPROVED_PLAN_HASH) throw new LocalMediaApplyError("Mã --plan-hash không khớp bản duyệt đã chốt.");
    if (!backupManifest) throw new LocalMediaApplyError("Chế độ --apply bắt buộc có --backup-manifest.");
    if (confirmation !== DEV_DB_NAME) {
      throw new LocalMediaApplyError("Chế độ --apply bắt buộc có --confirm-local-apply " + DEV_DB_NAME + ".");
    }
    return { mode: "apply", reviewRoot, planHash, backupManifest, confirmation };
  }

  if (confirmation !== undefined) {
    throw new LocalMediaApplyError("Chỉ dùng --confirm-local-apply cùng với --apply.");
  }
  return { mode: "dry-run", reviewRoot, planHash, backupManifest };
}

async function verifyExistingStorageObject(
  store: LocalMediaStore,
  key: string,
  expectedSha256: string,
  expectedBytes: number,
  label: string,
) {
  const headInfo = await store.head(key);
  if (!headInfo) return false;
  const headMime = headInfo.mime?.split(";")[0]?.trim().toLowerCase();
  if (headMime !== JPEG_MIME) {
    throw new LocalMediaApplyError("Xung đột hoặc thiếu MIME trên storage local cho " + label + ".");
  }
  if (typeof headInfo.bytes !== "number" || headInfo.bytes !== expectedBytes) {
    throw new LocalMediaApplyError("Xung đột hoặc thiếu kích thước trên storage local cho " + label + ".");
  }
  const existingBytes = await store.getBytes(key);
  if (!existingBytes) {
    throw new LocalMediaApplyError("Không đọc được nội dung đối tượng đã tồn tại cho " + label + ".");
  }
  assertJpegBytes(existingBytes, expectedSha256, expectedBytes, label);
  return true;
}

export async function runLocalMediaApply(
  options: LocalMediaOptions,
  deps: LocalMediaDeps = {},
): Promise<LocalMediaResult> {
  assertLocalMediaEnv();

  const loadPlan = deps.loadPlan ?? expansion;
  const readLocalPhoto = deps.readLocalPhoto ?? readVerifiedLocalPhoto;
  const verifyBackup = deps.verifyBackup ?? verifyBackupManifest;
  const connect = deps.connect ?? (() => createClient(targetUrl(devName)));
  const createStore = deps.createStore ?? (() => createLocalR2Store());

  if (options.mode === "apply") {
    if (typeof options.planHash !== "string" || options.planHash !== APPROVED_PLAN_HASH) {
      throw new LocalMediaApplyError("Chế độ apply bắt buộc có planHash khớp bản duyệt đã chốt.");
    }
    if (options.confirmation !== DEV_DB_NAME) {
      throw new LocalMediaApplyError("Thiếu xác nhận ghi đúng DB " + DEV_DB_NAME + ".");
    }
  }

  const plan = loadPlan(options.reviewRoot);
  if (plan.hash !== APPROVED_PLAN_HASH) {
    throw new LocalMediaApplyError("Plan hash tính toán không khớp mã bản duyệt đã chốt.");
  }
  if (options.planHash !== undefined && options.planHash !== plan.hash) {
    throw new LocalMediaApplyError("Plan hash truyền vào không khớp kế hoạch.");
  }
  if (plan.photos.length !== APPROVED_PHOTO_COUNT) {
    throw new LocalMediaApplyError("Kế hoạch ảnh phải có đúng 8 ảnh đã duyệt.");
  }
  const allowedSlugs = new Set([...plan.sites.map(s => s.slug), ...plan.editions.map(e => e.slug)]);
  for (const photo of plan.photos) {
    if (!allowedSlugs.has(photo.slug)) {
      throw new LocalMediaApplyError("Ảnh nằm ngoài phạm vi bản duyệt: " + photo.slug + ".");
    }
    if (photo.slug !== "llvt-ca-mau" && !plan.sites.some(s => s.slug === photo.slug)) {
      throw new LocalMediaApplyError("Từ chối ảnh ngoài danh sách được phép.");
    }
  }

  let backup: VerifiedBackupSummary | undefined;
  if (options.mode === "apply") {
    backup = verifyBackup(options.backupManifest);
  } else if (options.backupManifest) {
    backup = verifyBackup(options.backupManifest);
  }

  // Pre-verify all 8 local JPEG files before opening DB or storage.
  const prepared = plan.photos.map(photo => {
    const fileBytes = readLocalPhoto(options.reviewRoot, photo.path);
    assertJpegBytes(fileBytes, photo.sha256, photo.bytes, photo.file);
    const mediaId = deterministicMediaId(plan.hash, photo.slug, photo.target, photo.sha256);
    const objectKey = "media/" + mediaId;
    if (!demoKey(objectKey)) {
      throw new LocalMediaApplyError("Object key sinh ra không hợp lệ.");
    }
    return { photo, fileBytes, sha256: photo.sha256.toLowerCase(), mediaId, objectKey };
  });

  const db = connect();
  let store: LocalMediaStore | undefined;
  const actions: MediaActionReport[] = [];
  const counts = { total: prepared.length, skipped: 0, uploaded: 0, attached: 0 };

  try {
    store = createStore();
    // Gate: verify DB guard, migrations, and that the text phase is 100% applied (10 skipped).
    await db.$transaction(async (tx: Tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      await assertLocalDevTxGuard(tx);
      await checkMigrationPrerequisites(tx);
      const textState = await applyPlanCore(tx, plan, "dry-run");
      assert.deepEqual(
        textState.result,
        { created: 0, supplemented: 0, editions: 0, skipped: 10 },
        "Phase nội dung văn bản chưa hoàn tất (cần 10 skipped). Không nhập ảnh.",
      );
    }, { isolationLevel: "Serializable", timeout: 30000 });

    for (const item of prepared) {
      const { photo, sha256, mediaId, objectKey } = item;
      const isEdition = plan.editions.some(e => e.slug === photo.slug);

      // Read current owner/row state in a read-only transaction.
      const snapshot = await db.$transaction(async (tx: Tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await assertLocalDevTxGuard(tx);

        const site = isEdition ? null : await tx.site.findUnique({ where: { slug: photo.slug } });
        const edition = isEdition ? await tx.traditionArticle.findUnique({ where: { slug: photo.slug } }) : null;
        const owner = site ?? edition;
        if (!owner || owner.deletedAt) {
          throw new LocalMediaApplyError("Không tìm thấy bài đích đang hoạt động: " + photo.slug + ".");
        }
        const article = articleInput(owner.article);
        const existingPlacement = article.placements.find(p => p.mediaId === mediaId);
        const heroCollision = photo.target === "hero" &&
          article.placements.some(p => p.target === "hero" && p.mediaId !== mediaId);
        const rowById = await tx.siteMedia.findUnique({ where: { id: mediaId } });
        const rowByKey = rowById ? rowById : await tx.siteMedia.findFirst({ where: { objectKey } });
        const ownerMatches = (row: { siteId: string | null; traditionId: string | null }) =>
          isEdition ? row.traditionId === owner.id && row.siteId === null : row.siteId === owner.id && row.traditionId === null;

        if (rowByKey) {
          if (
            rowByKey.id !== mediaId ||
            rowByKey.objectKey !== objectKey ||
            !ownerMatches(rowByKey) ||
            rowByKey.mediaType !== "IMAGE" ||
            rowByKey.mimeType !== JPEG_MIME ||
            rowByKey.sizeBytes !== BigInt(photo.bytes) ||
            rowByKey.status !== "READY" ||
            rowByKey.deletionRequestedAt !== null ||
            rowByKey.objectDeletedAt !== null
          ) {
            throw new LocalMediaApplyError("Xung đột bản ghi SiteMedia cho " + photo.slug + ".");
          }
        }

        if (existingPlacement) {
          if (
            existingPlacement.target !== photo.target ||
            existingPlacement.caption !== photo.caption ||
            existingPlacement.credit !== photo.credit ||
            existingPlacement.source !== photo.source ||
            !rowByKey
          ) {
            throw new LocalMediaApplyError("Xung đột placement đã tồn tại cho " + photo.slug + ".");
          }
        } else {
          // Workflow creates SiteMedia(READY) + placement atomically.
          // Any existing row without a matching placement is a conflict (never revive or re-attach).
          if (rowByKey) {
            throw new LocalMediaApplyError("Xung đột bản ghi SiteMedia không có placement tương ứng cho " + photo.slug + ".");
          }
          if (heroCollision) {
            throw new LocalMediaApplyError("Xung đột vị trí hero cho " + photo.slug + ".");
          }
        }

        return {
          ownerId: owner.id,
          updatedAt: owner.updatedAt.toISOString(),
          alreadyAttached: Boolean(existingPlacement),
        };
      }, { isolationLevel: "Serializable", timeout: 15000 });

      const objectExists = await verifyExistingStorageObject(store, objectKey, sha256, photo.bytes, photo.file);

      if (snapshot.alreadyAttached) {
        if (!objectExists) {
          throw new LocalMediaApplyError("DB đã gắn READY nhưng thiếu object trên local R2: " + objectKey + ".");
        }
        counts.skipped++;
        actions.push({ slug: photo.slug, target: photo.target, mediaId, objectKey, bytes: photo.bytes, sha256, action: "SKIP" });
        continue;
      }

      if (options.mode === "dry-run") {
        actions.push({
          slug: photo.slug,
          target: photo.target,
          mediaId,
          objectKey,
          bytes: photo.bytes,
          sha256,
          action: objectExists ? "WOULD_ATTACH_EXISTING" : "WOULD_UPLOAD_AND_ATTACH",
        });
        continue;
      }

      let uploaded = false;
      if (!objectExists) {
        // Re-read & re-hash immediately before uploading to local R2.
        const freshBytes = readLocalPhoto(options.reviewRoot, photo.path);
        assertJpegBytes(freshBytes, photo.sha256, photo.bytes, photo.file);
        const putRes = await store.putIfAbsent(objectKey, freshBytes, JPEG_MIME);
        uploaded = putRes.status === "created";

        // Verify stored object bytes/SHA-256 before ever marking READY in DB.
        const verifiedAfterPut = await verifyExistingStorageObject(store, objectKey, sha256, photo.bytes, photo.file);
        if (!verifiedAfterPut) {
          throw new LocalMediaApplyError(
            "Không xác minh được object sau PUT (" + objectKey + "). Object deterministic có thể còn lại; chạy lại để resume.",
          );
        }
      }

      // Attach READY row and placement in a Serializable transaction with full recheck.
      try {
        await db.$transaction(async (tx: Tx) => {
          await assertLocalDevTxGuard(tx);
          await checkMigrationPrerequisites(tx);

          const site = isEdition ? null : await tx.site.findUnique({ where: { id: snapshot.ownerId } });
          const edition = isEdition ? await tx.traditionArticle.findUnique({ where: { id: snapshot.ownerId } }) : null;
          const owner = site ?? edition;
          if (!owner || owner.deletedAt) {
            throw new LocalMediaApplyError("Bài đích không còn hoạt động: " + photo.slug + ".");
          }
          if (owner.updatedAt.toISOString() !== snapshot.updatedAt) {
            throw new LocalMediaApplyError("Bài đã thay đổi trong lúc tải ảnh: " + photo.slug + ". Chạy lại để resume.");
          }

          const article = articleInput(owner.article);
          if (article.placements.some(p => p.mediaId === mediaId)) {
            throw new LocalMediaApplyError("Xung đột placement khi commit cho " + photo.slug + ".");
          }
          if (photo.target === "hero" && article.placements.some(p => p.target === "hero")) {
            throw new LocalMediaApplyError("Xung đột vị trí hero khi commit cho " + photo.slug + ".");
          }

          const existingRowById = await tx.siteMedia.findUnique({ where: { id: mediaId } });
          const existingRow = existingRowById ?? await tx.siteMedia.findFirst({ where: { objectKey } });
          if (existingRow) {
            // Never revive non-READY/deleted rows or re-attach orphaned rows without placement.
            throw new LocalMediaApplyError("Xung đột bản ghi SiteMedia đã tồn tại khi commit cho " + photo.slug + ".");
          }
          const count = await tx.siteMedia.count({
            where: isEdition ? { traditionId: owner.id } : { siteId: owner.id },
          });
          await tx.siteMedia.create({
            data: {
              id: mediaId,
              ...(isEdition ? { traditionId: owner.id } : { siteId: owner.id }),
              mediaType: "IMAGE",
              mimeType: JPEG_MIME,
              status: "READY",
              altText: photo.caption,
              sizeBytes: BigInt(photo.bytes),
              displayOrder: count,
              objectKey,
            },
          });

          const nextPlacements = [
            ...article.placements,
            {
              mediaId,
              target: photo.target,
              caption: photo.caption,
              credit: photo.credit,
              source: photo.source,
            },
          ];

          if (site) {
            await patchSiteIn(tx, site.id, patchInput({
              article: { ...article, placements: nextPlacements },
            }));
          } else if (edition) {
            const planEdition = plan.editions.find(e => e.slug === edition.slug);
            assert(planEdition, "Thiếu bản chuyên đề trong kế hoạch.");
            assert.equal(planEdition.historicalProfiles, undefined, "Không được sửa hồ sơ lãnh đạo");
            const currentEdition = editionInput({
              slug: edition.slug,
              title: edition.title,
              lead: edition.lead,
              sources: edition.sources,
              milestones: edition.milestones,
              article: { ...article, placements: [] },
            });
            if (!same(currentEdition, planEdition)) {
              throw new LocalMediaApplyError("Nội dung chuyên đề đã thay đổi ngoài kế hoạch: " + edition.slug + ".");
            }
            // Keep current edition fields intact and omit historicalProfiles so existing DB value is untouched.
            await publishIn(
              tx,
              editionInput({
                slug: edition.slug,
                title: edition.title,
                lead: edition.lead,
                sources: edition.sources,
                milestones: edition.milestones,
                article: { ...article, placements: nextPlacements },
              }),
              { id: edition.id, version: edition.updatedAt.toISOString() },
            );
          }
        }, { isolationLevel: "Serializable", timeout: 30000 });
      } catch (error) {
        const safeReason = error instanceof LocalMediaApplyError
          ? error.message
          : "Lỗi giao dịch DB khi gắn media.";
        throw new LocalMediaApplyError(
          `${safeReason} (objectKey=${objectKey}, mediaId=${mediaId}; object deterministic được giữ nguyên để resume idempotent, không tự xóa.)`,
        );
      }

      if (uploaded) counts.uploaded++;
      counts.attached++;
      actions.push({
        slug: photo.slug,
        target: photo.target,
        mediaId,
        objectKey,
        bytes: photo.bytes,
        sha256,
        action: uploaded ? "UPLOADED_AND_ATTACHED" : "ATTACHED_EXISTING",
      });
    }

    return {
      mode: options.mode,
      database: DEV_DB_NAME,
      bucket: localBucket,
      planHash: plan.hash,
      backup,
      actions,
      counts,
    };
  } finally {
    store?.close?.();
    await db.$disconnect();
  }
}

async function main() {
  const options = parseLocalMediaArgs(process.argv.slice(2));
  const res = await runLocalMediaApply(options);
  console.log(
    res.mode === "dry-run"
      ? `MEDIA DRY-RUN READ-ONLY · ${res.database} · ${res.bucket}`
      : `MEDIA APPLIED · ${res.database} · ${res.bucket}`,
  );
  console.log("planHash:", res.planHash);
  console.log("counts:", res.counts);
  for (const a of res.actions) {
    console.log(`${a.slug} [${a.target}] ${a.action} key=${a.objectKey} bytes=${a.bytes}`);
  }
}

if (typeof require !== "undefined" && require.main === module) {
  main().catch(error => {
    const safeMessage =
      error instanceof LocalMediaApplyError || error instanceof BackupManifestError
        ? error.message
        : error instanceof Error && (
              error.message.startsWith("Thiếu migration") ||
              error.message.startsWith("Schema DB") ||
              error.message.startsWith("Sai máy chủ") ||
              error.message.startsWith("Phase nội dung")
            )
          ? error.message
          : "Dừng local-media-apply. Kiểm tra NEXT_PUBLIC_LOCAL_R2=1, NODE_ENV=development, local R2, backup manifest và xung đột.";
    console.error(safeMessage);
    process.exitCode = 1;
  });
}
