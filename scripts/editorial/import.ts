import { createClient } from "../../src/server/persistence/prisma";
import { localUrl } from "../local-db";
import { digest, mode, PackError, plan, seedPreview, slugs } from "./pack";

async function restore(expected?: string) {
  const url = new URL(localUrl());
  url.pathname = "/ca_mau_a12_restore";
  const db = createClient(url.href);
  try {
    return await db.$transaction(async tx => {
      if (!expected) await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [guard] = await tx.$queryRaw<{ ok: boolean }[]>`
        SELECT current_database() = 'ca_mau_a12_restore' AND current_user = 'ca_mau_dev'
        AND inet_server_addr() = '127.0.0.1'::inet AND inet_server_port() = 5432
        AND current_schema() = 'public' AND datdba = current_user::regrole AS ok
        FROM pg_database WHERE datname = current_database()`;
      if (!guard?.ok) throw new PackError("Sai máy chủ, DB restore hoặc owner.");
      if (expected) for (const slug of [...slugs].sort()) {
        await tx.$queryRaw`SELECT id FROM "Site" WHERE slug = ${slug} FOR UPDATE`;
      }
      const read = () => tx.site.findMany({
        where: { slug: { in: slugs } }, orderBy: { slug: "asc" },
        include: { commune: { select: { name: true, sourceCode: true, isActive: true } },
          milestones: { orderBy: { sortOrder: "asc" } } },
      });
      const rows = await read();
      const actions = plan(rows);
      const hash = digest([rows, actions]);
      if (expected && actions.some(a => !a.skip)) {
        if (hash !== expected) throw new PackError("Snapshot thay đổi. Cần đối chiếu lại.");
        for (const { slug, data, skip } of actions) {
          if (skip) continue;
          const { milestones, ...fields } = data;
          const { id: siteId } = await tx.site.update({ where: { slug }, data: fields });
          // Only insertions into the ordered seed. Move old rows rightmost first, preserving IDs.
          for (const { id, ...point } of milestones.slice().reverse()) {
            if (id) await tx.siteMilestone.update({ where: { id, siteId }, data: point });
            else await tx.siteMilestone.create({ data: { ...point, siteId } });
          }
        }
        if (!plan(await read()).every(a => a.skip)) throw new PackError("Đối chiếu sau ghi thất bại.");
      }
      return { actions, hash };
    }, { isolationLevel: "Serializable", timeout: 15000 });
  } finally { await db.$disconnect(); }
}

async function main() {
  const options = mode(process.argv.slice(2));
  const { actions, hash } = options.restore ? await restore(options.expected) :
    { actions: plan(seedPreview()), hash: "OFFLINE" };
  console.log(options.restore ? "ca_mau_a12_restore" : "SEED PREVIEW · không kết nối DB", hash);
  for (const { slug, skip, data } of actions) console.log(slug, skip ? "SKIP" : options.expected ? "UPDATED" : "WOULD_UPDATE",
    data.milestones.length, "mốc,", data.milestones.filter(m => m.id).length, "mốc giữ ID");
}
main().catch(error => {
  console.error(error instanceof PackError ? error.message : "Dừng nhập. Kiểm tra cấu hình local, quyền và migration.");
  process.exitCode = 1;
});
