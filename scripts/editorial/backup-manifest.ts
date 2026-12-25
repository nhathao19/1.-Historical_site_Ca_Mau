import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { DEV_DB_NAME } from "./apply-core";

export const DEFAULT_MAX_BACKUP_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000; // 5 minutes
const SHA256_RE = /^[a-f0-9]{64}$/i;

export class BackupManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupManifestError";
  }
}

export type BackupMediaFile = {
  file: string;
  size: number;
  sha256: string;
};

export type BackupManifest = {
  database: string;
  dump: {
    file: string;
    bytes: number;
    sha256: string;
    archiveListVerified: boolean;
  };
  media: {
    path: string;
    stableSnapshotVerified: boolean;
    files: BackupMediaFile[];
  };
};

export type VerifiedBackupSummary = {
  database: string;
  dumpBytes: number;
  dumpSha256: string;
  mediaFileCount: number;
  mediaTotalBytes: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function assertSafeRelativePath(raw: string, label: string): string {
  if (typeof raw !== "string" || !raw.length || raw.includes("\0")) {
    throw new BackupManifestError("Đường dẫn không hợp lệ: " + label);
  }
  if (raw.includes(":")) {
    throw new BackupManifestError("Không cho phép ký tự ':' hoặc Windows ADS: " + label);
  }
  if (isAbsolute(raw) || raw.startsWith("\\") || raw.startsWith("/") || /^[a-zA-Z]:/.test(raw)) {
    throw new BackupManifestError("Không cho phép đường dẫn tuyệt đối: " + label);
  }
  const normalized = raw.replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (segments.some(seg => seg === "" || seg === "." || seg === ".." || /[. ]$/.test(seg))) {
    throw new BackupManifestError("Phát hiện path traversal hoặc phân đoạn không hợp lệ: " + label);
  }
  return segments.join(sep);
}

function resolveNoSymlink(baseReal: string, safeRelPath: string, expect: "file" | "dir", label: string) {
  const segments = safeRelPath.split(sep);
  let current = baseReal;
  for (let i = 0; i < segments.length; i++) {
    current = join(current, segments[i]);
    let stat;
    try {
      stat = lstatSync(current);
    } catch {
      throw new BackupManifestError("Không tìm thấy tệp hoặc thư mục sao lưu: " + label);
    }
    if (stat.isSymbolicLink()) {
      throw new BackupManifestError("Từ chối symlink trong bản sao lưu: " + label);
    }
    const isLast = i === segments.length - 1;
    if (!isLast && !stat.isDirectory()) {
      throw new BackupManifestError("Cấu trúc thư mục sao lưu không hợp lệ: " + label);
    }
    if (isLast && expect === "file" && !stat.isFile()) {
      throw new BackupManifestError("Đường dẫn phải là tệp thường: " + label);
    }
    if (isLast && expect === "dir" && !stat.isDirectory()) {
      throw new BackupManifestError("Đường dẫn phải là thư mục: " + label);
    }
  }
  const resolvedReal = realpathSync(current);
  if (resolvedReal !== baseReal && !resolvedReal.startsWith(baseReal + sep)) {
    throw new BackupManifestError("Đường dẫn vượt ngoài thư mục sao lưu: " + label);
  }
  return { path: resolvedReal, stat: lstatSync(resolvedReal) };
}

function assertFreshMtime(mtimeMs: number, nowMs: number, maxAgeMs: number, label: string) {
  if (mtimeMs > nowMs + MAX_FUTURE_SKEW_MS) {
    throw new BackupManifestError("Thời gian sửa đổi ở tương lai bất thường: " + label);
  }
  if (nowMs - mtimeMs > maxAgeMs) {
    throw new BackupManifestError("Bản sao lưu đã quá hạn freshness: " + label);
  }
}

function collectFilesNoSymlink(rootReal: string, dir: string, out: string[]) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const stat = lstatSync(full);
    if (stat.isSymbolicLink()) {
      throw new BackupManifestError("Từ chối symlink trong media snapshot.");
    }
    if (stat.isDirectory()) {
      collectFilesNoSymlink(rootReal, full, out);
    } else if (stat.isFile()) {
      const rel = relative(rootReal, full).replace(/\\/g, "/");
      out.push(rel);
    } else {
      throw new BackupManifestError("Loại tệp không được hỗ trợ trong media snapshot.");
    }
  }
}

export function validateBackupManifestShape(raw: unknown): BackupManifest {
  if (!isRecord(raw)) {
    throw new BackupManifestError("Manifest sao lưu phải là đối tượng JSON.");
  }
  if (raw.database !== DEV_DB_NAME) {
    throw new BackupManifestError("Sai database trong backup manifest.");
  }

  if (!isRecord(raw.dump)) {
    throw new BackupManifestError("Thiếu trường dump trong backup manifest.");
  }
  const { file, bytes, sha256, archiveListVerified } = raw.dump;
  assertSafeRelativePath(file as string, "dump.file");
  if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes <= 0) {
    throw new BackupManifestError("dump.bytes phải là số nguyên dương.");
  }
  if (typeof sha256 !== "string" || !SHA256_RE.test(sha256)) {
    throw new BackupManifestError("dump.sha256 không đúng định dạng SHA-256.");
  }
  if (archiveListVerified !== true) {
    throw new BackupManifestError("dump.archiveListVerified phải là true.");
  }

  if (!isRecord(raw.media)) {
    throw new BackupManifestError("Thiếu trường media trong backup manifest.");
  }
  const { path: mediaPath, stableSnapshotVerified, files } = raw.media;
  assertSafeRelativePath(mediaPath as string, "media.path");
  if (stableSnapshotVerified !== true) {
    throw new BackupManifestError("media.stableSnapshotVerified phải là true.");
  }
  if (!Array.isArray(files)) {
    throw new BackupManifestError("media.files phải là mảng.");
  }

  const seen = new Set<string>();
  const validatedFiles: BackupMediaFile[] = [];
  for (const item of files) {
    if (!isRecord(item)) {
      throw new BackupManifestError("Phần tử media.files không hợp lệ.");
    }
    const rel = assertSafeRelativePath(item.file as string, "media.files[].file").replace(/\\/g, "/");
    if (seen.has(rel)) {
      throw new BackupManifestError("Trùng tệp trong media.files.");
    }
    seen.add(rel);
    if (typeof item.size !== "number" || !Number.isSafeInteger(item.size) || item.size < 0) {
      throw new BackupManifestError("media.files[].size phải là số nguyên không âm.");
    }
    if (typeof item.sha256 !== "string" || !SHA256_RE.test(item.sha256)) {
      throw new BackupManifestError("media.files[].sha256 không đúng định dạng SHA-256.");
    }
    validatedFiles.push({ file: rel, size: item.size, sha256: item.sha256.toLowerCase() });
  }

  return {
    database: raw.database,
    dump: {
      file: file as string,
      bytes,
      sha256: sha256.toLowerCase(),
      archiveListVerified: true,
    },
    media: {
      path: mediaPath as string,
      stableSnapshotVerified: true,
      files: validatedFiles,
    },
  };
}

export function verifyBackupManifest(
  manifestPath: string,
  options: { nowMs?: number; maxAgeMs?: number } = {},
): VerifiedBackupSummary {
  const nowMs = options.nowMs ?? Date.now();
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_MAX_BACKUP_AGE_MS;

  if (!manifestPath || manifestPath.includes("\0")) {
    throw new BackupManifestError("Đường dẫn backup manifest không hợp lệ.");
  }

  let manifestStat;
  try {
    manifestStat = lstatSync(manifestPath);
  } catch {
    throw new BackupManifestError("Không tìm thấy tệp backup manifest.");
  }
  if (manifestStat.isSymbolicLink() || !manifestStat.isFile()) {
    throw new BackupManifestError("Backup manifest phải là tệp thường, không được là symlink.");
  }
  assertFreshMtime(manifestStat.mtimeMs, nowMs, maxAgeMs, "manifest");

  let parsed: unknown;
  try {
    const rawText = readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, "");
    parsed = JSON.parse(rawText);
  } catch {
    throw new BackupManifestError("Không thể phân tích JSON của backup manifest.");
  }

  const manifest = validateBackupManifestShape(parsed);
  const baseReal = realpathSync(dirname(manifestPath));

  // Verify dump file (no symlink, no traversal, fresh mtime, exact size & SHA-256).
  const dumpRel = assertSafeRelativePath(manifest.dump.file, "dump.file");
  const dumpEntry = resolveNoSymlink(baseReal, dumpRel, "file", "dump.file");
  assertFreshMtime(dumpEntry.stat.mtimeMs, nowMs, maxAgeMs, "dump.file");
  if (dumpEntry.stat.size !== manifest.dump.bytes) {
    throw new BackupManifestError("Kích thước tệp dump không khớp manifest.");
  }
  const actualDumpSha = sha256Hex(readFileSync(dumpEntry.path));
  if (actualDumpSha !== manifest.dump.sha256) {
    throw new BackupManifestError("Mã SHA-256 của tệp dump không khớp manifest.");
  }

  // Verify media snapshot directory & exact file list.
  const mediaRel = assertSafeRelativePath(manifest.media.path, "media.path");
  const mediaEntry = resolveNoSymlink(baseReal, mediaRel, "dir", "media.path");
  assertFreshMtime(mediaEntry.stat.mtimeMs, nowMs, maxAgeMs, "media.path");

  const actualFiles: string[] = [];
  collectFilesNoSymlink(mediaEntry.path, mediaEntry.path, actualFiles);
  actualFiles.sort();
  const expectedFiles = manifest.media.files.map(f => f.file).sort();
  if (actualFiles.length !== expectedFiles.length || actualFiles.some((f, i) => f !== expectedFiles[i])) {
    throw new BackupManifestError("Danh sách tệp trong media snapshot không khớp manifest.");
  }

  let mediaTotalBytes = 0;
  for (const item of manifest.media.files) {
    const fileRel = assertSafeRelativePath(item.file, "media.files[].file");
    const entry = resolveNoSymlink(mediaEntry.path, fileRel, "file", "media.files[].file");
    if (entry.stat.size !== item.size) {
      throw new BackupManifestError("Kích thước tệp media không khớp manifest.");
    }
    const actualSha = sha256Hex(readFileSync(entry.path));
    if (actualSha !== item.sha256) {
      throw new BackupManifestError("Mã SHA-256 tệp media không khớp manifest.");
    }
    mediaTotalBytes += entry.stat.size;
  }

  return {
    database: manifest.database,
    dumpBytes: dumpEntry.stat.size,
    dumpSha256: actualDumpSha,
    mediaFileCount: manifest.media.files.length,
    mediaTotalBytes,
  };
}
