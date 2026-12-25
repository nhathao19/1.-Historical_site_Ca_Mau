import { validateSnapshot } from "../../src/modules/communes/boundary-validation";
import { verifyCommunes } from "../../src/modules/communes/commune-import";
import { special } from "./special";
import { createClient } from "../../src/server/persistence/prisma";
import { localUrl } from "../local-db";
import { digest, mode, PackError, planAll, seedPreview, targets } from "./pack";

async function restore(expected?: string) {
  const snapshot = validateSnapshot();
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
      const areas = await verifyCommunes(tx, snapshot);
      if (expected) for (const slug of [...targets].sort()) {
        await tx.$queryRaw`SELECT id FROM "Site" WHERE slug = ${slug} FOR UPDATE`;
      }
      const read = () => tx.site.findMany({
        where: { OR: [{ slug: { in: targets } }, { name: { in: special.map(s => s.name) } }] }, orderBy: { slug: "asc" },
        include: { commune: { select: { name: true, sourceCode: true, isActive: true } },
          milestones: { orderBy: { sortOrder: "asc" } } },
      });
      const rows = await read();
      const actions = planAll(rows, areas);
      const hash = digest([rows, actions]);
      if (expected && [...actions.updates, ...actions.additions].some(a => !a.skip)) {
        if (hash !== expected) throw new PackError("Snapshot thay đổi. Cần đối chiếu lại.");
        for (const { slug, data, skip } of actions.updates) {
          if (skip) continue;
          const { milestones, ...fields } = data;
          const { id: siteId } = await tx.site.update({ where: { slug }, data: fields });
          // Only insertions into the ordered seed. Move old rows rightmost first, preserving IDs.
          for (const { id, ...point } of milestones.slice().reverse()) {
            if (id) await tx.siteMilestone.update({ where: { id, siteId }, data: point });
            else await tx.siteMilestone.create({ data: { ...point, siteId } });
          }
        }
        for (const { name, slug, communeId, data, skip } of actions.additions) {
          if (skip) continue;
          const { milestones, ...fields } = data;
          await tx.site.create({ data: { name, slug, communeId, ...fields, milestones: { create: milestones } } });
        }
        const verified = planAll(await read(), areas);
        if (![...verified.updates, ...verified.additions].every(a => a.skip)) throw new PackError("Đối chiếu sau ghi thất bại.");
      }
      return { actions, hash };
    }, { isolationLevel: "Serializable", timeout: 15000 });
  } finally { await db.$disconnect(); }
}

async function main() {
  const options = mode(process.argv.slice(2));
  const { actions, hash } = options.restore ? await restore(options.expected) :
    { actions: planAll(seedPreview(), validateSnapshot().map(a => ({ ...a, id: a.sourceCode }))), hash: "OFFLINE" };
  console.log(options.restore ? "ca_mau_a12_restore" : "SEED PREVIEW · không kết nối DB", hash);
  for (const { slug, skip, data } of actions.updates) console.log(slug, skip ? "SKIP" : options.expected ? "UPDATED" : "WOULD_UPDATE",
    data.milestones.length, "mốc,", data.milestones.filter(m => m.id).length, "mốc giữ ID");
  for (const { slug, skip, data } of actions.additions) console.log(slug, skip ? "SKIP" : options.expected ? "CREATED" : "WOULD_CREATE", data.milestones.length, "mốc");
}
main().catch(error => {
  console.error(error instanceof PackError ? error.message : "Dừng nhập. Kiểm tra cấu hình local, quyền và migration.");
  process.exitCode = 1;
});
