import assert from "node:assert/strict";
import type { PrismaClient } from "../../src/generated/prisma/client";
import { guard, testName } from "../auth-target";
import { applyPlanCore } from "./apply-core";
import { expansion } from "./expansion";

// Exposed only to the guarded database rehearsal. There is no apply mode on the CLI.
export async function rehearse(db: PrismaClient, root: string, expected: string) {
  await guard(db, testName);
  const plan = expansion(root);
  assert.equal(plan.hash, expected, "Sai mã kế hoạch");
  return db.$transaction(async tx => {
    const { result } = await applyPlanCore(tx, plan, "apply");
    return result;
  }, { isolationLevel: "Serializable", timeout: 30000 });
}
