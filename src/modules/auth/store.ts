import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, Prisma } from "../../generated/prisma/client";
import { canonical, newHash } from "./password";

export const lifetime = 8 * 3600_000;
const primary = { id: "primary" };
const credentials = { username: true, passwordHash: true };
type Verified = { username: string; passwordHash: string };
export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function lock(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT "id" FROM "Admin" WHERE "id" = 'primary' FOR UPDATE`;
  return tx.admin.findUnique({ where: primary, select: credentials });
}

export function authStore(db: PrismaClient) {
  return {
    credentials: async () => db.admin.findUnique({ where: primary, select: credentials }),

    async issue(verified: Verified) {
      const token = randomBytes(32).toString("base64url");
      const tokenHash = digest(token);
      return db.$transaction(async tx => {
        const current = await lock(tx);
        if (!current || current.passwordHash !== verified.passwordHash ||
            current.username !== verified.username) return null;
        const createdAt = new Date();
        const expiresAt = new Date(Math.floor((createdAt.getTime() + lifetime) / 1000) * 1000);
        await tx.adminSession.create({ data: { tokenHash, adminId: primary.id, createdAt, expiresAt } });
        return { token, data: { admin: { ...primary, username: current.username }, expiresAt } };
      });
    },

    async read(tokenHash: string) {
      const session = await db.adminSession.findUnique({
        where: { tokenHash },
        select: { expiresAt: true, revokedAt: true, createdAt: true,
          admin: { select: { id: true, username: true, passwordChangedAt: true } } },
      });
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now() ||
          session.admin.id !== primary.id || session.createdAt < session.admin.passwordChangedAt) return null;
      const { id, username } = session.admin;
      return { admin: { id, username }, expiresAt: session.expiresAt };
    },

    async revoke(tokenHash: string) {
      await db.adminSession.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
    },
  };
}
export type Store = ReturnType<typeof authStore>;

export async function provision(db: PrismaClient, operation: "bootstrap" | "recover", name: string, password: string) {
  const username = canonical(name);
  if (!username) throw Error("Tên đăng nhập không hợp lệ.");
  const passwordHash = await newHash(password);
  await db.$transaction(async tx => {
    const current = await lock(tx);
    const passwordChangedAt = new Date();
    if (operation === "bootstrap" && !current) {
      await tx.admin.create({ data: { ...primary, username, passwordHash, passwordChangedAt } });
    } else if (operation === "recover" && current?.username === username) {
      await tx.admin.update({ where: primary, data: { passwordHash, passwordChangedAt } });
      await tx.adminSession.updateMany({
        where: { adminId: primary.id, revokedAt: null }, data: { revokedAt: passwordChangedAt },
      });
    } else throw Error("Trạng thái tài khoản không phù hợp.");
  });
}

export async function cleanup(db: PrismaClient, apply: boolean) {
  const where = { OR: [{ revokedAt: { not: null } }, { expiresAt: { lte: new Date() } }] };
  return apply ? (await db.adminSession.deleteMany({ where })).count : db.adminSession.count({ where });
}
