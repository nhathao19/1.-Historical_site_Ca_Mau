import assert from "node:assert/strict";
import type { PrismaClient } from "../../src/generated/prisma/client";
import { createClient } from "../../src/server/persistence/prisma";
import { devName, targetUrl } from "../auth-target";
import {
  APPROVED_PLAN_HASH,
  applyPlanCore,
  assertLocalDevTxGuard,
  checkMigrationPrerequisites,
  DEV_DB_NAME,
  type ApplyCoreOutput,
  type Tx,
} from "./apply-core";
import { BackupManifestError, verifyBackupManifest, type VerifiedBackupSummary } from "./backup-manifest";
import { expansion, type Expansion } from "./expansion";

const SHA256_LOWER_RE = /^[a-f0-9]{64}$/;

export class LocalApplyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalApplyError";
  }
}

export type LocalApplyOptions =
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

export type LocalApplyDeps = {
  loadPlan?: (root: string) => Expansion;
  verifyBackup?: (manifestPath: string) => VerifiedBackupSummary;
  connect?: () => PrismaClient;
};

export type LocalApplyResult = {
  mode: "dry-run" | "apply";
  database: typeof DEV_DB_NAME;
  planHash: string;
  backup?: VerifiedBackupSummary;
  output: ApplyCoreOutput;
};

function takeFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new LocalApplyError("Thiếu giá trị cho tham số " + flag + ".");
  }
  return value;
}

export function parseLocalApplyArgs(args: string[]): LocalApplyOptions {
  let hasDryRun = false;
  let hasApply = false;
  let reviewRoot: string | undefined;
  let planHash: string | undefined;
  let backupManifest: string | undefined;
  let confirmation: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === "--dry-run") {
      if (hasDryRun) throw new LocalApplyError("Trùng tham số --dry-run.");
      hasDryRun = true;
    } else if (token === "--apply") {
      if (hasApply) throw new LocalApplyError("Trùng tham số --apply.");
      hasApply = true;
    } else if (token === "--review") {
      if (reviewRoot !== undefined) throw new LocalApplyError("Trùng tham số --review.");
      reviewRoot = takeFlagValue(args, i, token);
      i++;
    } else if (token === "--plan-hash") {
      if (planHash !== undefined) throw new LocalApplyError("Trùng tham số --plan-hash.");
      planHash = takeFlagValue(args, i, token);
      i++;
    } else if (token === "--backup-manifest") {
      if (backupManifest !== undefined) throw new LocalApplyError("Trùng tham số --backup-manifest.");
      backupManifest = takeFlagValue(args, i, token);
      i++;
    } else if (token === "--confirm-local-apply") {
      if (confirmation !== undefined) throw new LocalApplyError("Trùng tham số --confirm-local-apply.");
      confirmation = takeFlagValue(args, i, token);
      i++;
    } else {
      throw new LocalApplyError("Tham số không hợp lệ hoặc không được phép.");
    }
  }

  if (hasDryRun && hasApply) {
    throw new LocalApplyError("Không thể dùng đồng thời --dry-run và --apply.");
  }
  if (!reviewRoot) {
    throw new LocalApplyError("Bắt buộc truyền --review <thư mục bản duyệt>.");
  }
  if (planHash !== undefined && !SHA256_LOWER_RE.test(planHash)) {
    throw new LocalApplyError("Mã --plan-hash phải là SHA-256 hex chữ thường 64 ký tự.");
  }

  if (hasApply) {
    if (!planHash) {
      throw new LocalApplyError("Chế độ --apply bắt buộc có --plan-hash.");
    }
    if (planHash !== APPROVED_PLAN_HASH) {
      throw new LocalApplyError("Mã --plan-hash không khớp bản duyệt đã chốt.");
    }
    if (!backupManifest) {
      throw new LocalApplyError("Chế độ --apply bắt buộc có --backup-manifest.");
    }
    if (confirmation !== DEV_DB_NAME) {
      throw new LocalApplyError("Chế độ --apply bắt buộc có --confirm-local-apply " + DEV_DB_NAME + ".");
    }
    return {
      mode: "apply",
      reviewRoot,
      planHash,
      backupManifest,
      confirmation,
    };
  }

  if (confirmation !== undefined) {
    throw new LocalApplyError("Chỉ dùng --confirm-local-apply cùng với --apply.");
  }

  return {
    mode: "dry-run",
    reviewRoot,
    planHash,
    backupManifest,
  };
}

export async function runLocalApply(
  options: LocalApplyOptions,
  deps: LocalApplyDeps = {},
): Promise<LocalApplyResult> {
  if (process.env.NODE_ENV === "production") {
    throw new LocalApplyError("Từ chối chạy trong môi trường production.");
  }

  const loadPlan = deps.loadPlan ?? expansion;
  const verifyBackup = deps.verifyBackup ?? verifyBackupManifest;
  const connect = deps.connect ?? (() => createClient(targetUrl(devName)));

  const plan = loadPlan(options.reviewRoot);
  if (plan.hash !== APPROVED_PLAN_HASH) {
    throw new LocalApplyError("Plan hash tính toán không khớp mã bản duyệt đã chốt.");
  }
  if (options.planHash !== undefined && options.planHash !== plan.hash) {
    throw new LocalApplyError("Plan hash truyền vào không khớp kế hoạch.");
  }

  let backup: VerifiedBackupSummary | undefined;
  if (options.mode === "apply") {
    if (typeof options.planHash !== "string" || options.planHash !== APPROVED_PLAN_HASH) {
      throw new LocalApplyError("Chế độ apply bắt buộc có planHash khớp bản duyệt đã chốt.");
    }
    if (options.confirmation !== DEV_DB_NAME) {
      throw new LocalApplyError("Thiếu xác nhận ghi đúng DB " + DEV_DB_NAME + ".");
    }
    // Verify backup manifest, dump hash/size, freshness and media snapshot BEFORE opening DB.
    backup = verifyBackup(options.backupManifest);
  } else if (options.backupManifest) {
    backup = verifyBackup(options.backupManifest);
  }

  const db = connect();
  try {
    const output = await db.$transaction(async (tx: Tx) => {
      if (options.mode === "dry-run") {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      }
      await assertLocalDevTxGuard(tx);
      await checkMigrationPrerequisites(tx);

      const applied = await applyPlanCore(tx, plan, options.mode);

      if (options.mode === "apply") {
        // Verify idempotence inside the same transaction; rollback everything if not clean.
        const check = await applyPlanCore(tx, plan, "dry-run");
        assert.deepEqual(
          check.result,
          { created: 0, supplemented: 0, editions: 0, skipped: 10 },
          "Kiểm tra idempotent sau khi ghi thất bại; hủy giao dịch.",
        );
      }

      return applied;
    }, { isolationLevel: "Serializable", timeout: 30000 });

    return {
      mode: options.mode,
      database: DEV_DB_NAME,
      planHash: plan.hash,
      backup,
      output,
    };
  } finally {
    await db.$disconnect();
  }
}

async function main() {
  const options = parseLocalApplyArgs(process.argv.slice(2));
  const res = await runLocalApply(options);
  console.log(
    res.mode === "dry-run"
      ? "DRY-RUN READ-ONLY · " + res.database
      : "APPLIED · " + res.database,
  );
  console.log("planHash:", res.planHash);
  if (res.backup) {
    console.log(
      "backupVerified:",
      `dump=${res.backup.dumpBytes}B sha256=${res.backup.dumpSha256.slice(0, 12)}... mediaFiles=${res.backup.mediaFileCount}`,
    );
  }
  const { created, supplemented, editions, skipped } = res.output.result;
  console.log("counts:", { created, supplemented, editions, skipped });
  for (const item of res.output.actions) {
    console.log(
      `${item.kind}:${item.slug} ${item.action} milestones=${item.milestones} preservedIds=${item.preservedMilestoneIds}`,
    );
  }
}

if (typeof require !== "undefined" && require.main === module) {
  main().catch(error => {
    const safeMessage =
      error instanceof LocalApplyError || error instanceof BackupManifestError
        ? error.message
        : error instanceof Error && (
              error.message.startsWith("Thiếu migration") ||
              error.message.startsWith("Schema DB") ||
              error.message.startsWith("Sai máy chủ") ||
              error.message.startsWith("Từ chối") ||
              error.message.startsWith("Nội dung khác") ||
              error.message.startsWith("Chuyên đề đã biên tập") ||
              error.message.startsWith("Sai định danh") ||
              error.message.startsWith("Thiếu mã mốc cũ") ||
              error.message.startsWith("Chỉ cho phép") ||
              error.message.startsWith("Không được sửa")
            )
          ? error.message
          : "Dừng local-apply. Kiểm tra cấu hình local, backup manifest, migration và xung đột dữ liệu.";
    console.error(safeMessage);
    process.exitCode = 1;
  });
}
