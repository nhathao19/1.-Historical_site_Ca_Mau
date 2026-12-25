import Link from "next/link";
import { createClient } from "@/server/persistence/prisma";
import { HERITAGE_COLLECTION_REGISTRY } from "@/modules/sites/heritage-collections";
import { eventNote, selectEvents, vietnamDay } from "@/modules/learning/on-this-day";

const shared = globalThis as typeof globalThis & { communeDb?: ReturnType<typeof createClient> };

async function eventsFor(now: Date) {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  try {
    const db = shared.communeDb ??= createClient(url);
    const rows = await db.siteMilestone.findMany({
      where: {
        dateLabel: { not: null },
        site: { slug: { in: Object.keys(HERITAGE_COLLECTION_REGISTRY) }, deletedAt: null, commune: { isActive: true } },
      },
      select: {
        id: true, dateLabel: true, title: true, description: true,
        site: { select: { slug: true, name: true, educationalValue: true } },
      },
      orderBy: [{ siteId: "asc" }, { sortOrder: "asc" }],
    });
    return selectEvents(rows, now);
  } catch {
    return null;
  }
}

export async function OnThisDay() {
  const now = new Date();
  const day = vietnamDay(now);
  const result = await eventsFor(now);
  return (
    <section aria-labelledby="today-heading" className="my-6 rounded border border-outline-variant bg-surface-container-lowest p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded bg-mangrove-container px-2 py-1 font-label text-label-lg text-on-mangrove-container">{day}</span>
        <h2 id="today-heading" className="font-headline text-headline-md text-primary">Ngày này trong lịch sử</h2>
      </div>
      {(!result || result.upcoming || !result.events.length) && (
        <p className="mt-2 text-body-sm text-on-surface-variant">
          {result ? "Hôm nay chưa có mốc lịch sử nào được ghi nhận." : "Chưa thể tải các mốc lịch sử hôm nay."}
        </p>
      )}
      {result?.upcoming && (
        <p className="mt-4 font-label text-label-lg text-mangrove">Sắp tới · {result.upcoming}</p>
      )}
      {result && result.events.length > 0 && (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {result.events.map(({ id, title, dateLabel, description, site }) => {
            const { text, sources } = eventNote(description, site.educationalValue);
            return (
              <li key={id} className="min-w-0 border-l-2 border-tertiary pl-4 [overflow-wrap:anywhere]">
                <p className="text-body-sm text-on-surface-variant"><strong className="text-accent">{dateLabel}</strong> · {site.name}</p>
                <h3 className="font-headline text-headline-sm text-primary">{title}</h3>
                {text && <p className="line-clamp-2 text-body-sm text-on-surface-variant">{text}</p>}
                <div className="flex flex-wrap gap-x-4 text-label-lg text-secondary">
                  <Link className="py-3 hover:underline" aria-label={"Đọc bài về " + site.name}
                    href={"/di-tich/" + encodeURIComponent(site.slug)}>Đọc bài →</Link>
                  {sources.map(({ href, hostname }, i) => (
                    <a key={i} className="py-3 underline" href={href} target="_blank" rel="noopener noreferrer">Nguồn · {hostname} ↗</a>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
