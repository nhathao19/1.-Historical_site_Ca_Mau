import { expect, test, vi } from "vitest";
import { guard, testName, targetUrl } from "../../scripts/auth-target";
import { createClient } from "../../src/server/persistence/prisma";
import { editionInput } from "../../src/modules/traditions/input";
import { detail, publish, readings } from "../../src/modules/traditions/service";
import { issueIntent, completeMedia } from "../../src/modules/media/service";
import type { HistoricalProfile } from "../../src/modules/traditions/profiles";

const uid = (n: number) => "a1241000-0000-4000-8000-" + String(n).padStart(12, "0");

function syntheticEdition(slug: string, extra: Record<string, unknown> = {}) {
  return {
    slug,
    title: "Chuyên đề mẫu " + slug,
    lead: "Nội dung kiểm thử tổng hợp.",
    sources: ["https://example.org/" + slug],
    article: {
      sections: [{ id: uid(1), heading: "Mục mẫu", body: "Nội dung mẫu." }],
      placements: [],
    },
    milestones: [{ id: uid(2), title: "Mốc mẫu", dateLabel: "1975", description: null, sortOrder: 0 }],
    ...extra,
  };
}

function profile(mediaId: string | null = null, overrides: Partial<HistoricalProfile> = {}): HistoricalProfile {
  return {
    id: uid(10),
    role: "COMMAND",
    title: "Chức vụ lịch sử mẫu",
    name: "Nhân vật lịch sử mẫu A",
    period: "1960–1965",
    verification: "provisional",
    note: "Hồ sơ tổng hợp phục vụ kiểm thử.",
    source: "https://example.org/profile-source",
    sortOrder: 0,
    mediaId,
    ...overrides,
  };
}

test("historicalProfiles DB/API contract: omission preserves, [] clears, null rejects, media owner/status & stale version", async () => {
  const db = createClient(targetUrl(testName));
  const ids: string[] = [];
  const store = {
    sign: async () => "https://offline.invalid",
    head: async () => ({ bytes: 10, mime: "image/jpeg" }),
    remove: vi.fn(async () => true),
  };
  vi.stubEnv("MEDIA_DELIVERY_ORIGIN", "https://offline.invalid");

  try {
    await guard(db, testName);
    if (await db.traditionArticle.count()) throw Error("Cần DB test trống");

    // 1. Explicit null is rejected with 400 VALIDATION_ERROR.
    expect(() => editionInput(syntheticEdition("sample-a", { historicalProfiles: null }))).toThrow(
      expect.objectContaining({
        status: 400,
        code: "VALIDATION_ERROR",
        fields: expect.objectContaining({ historicalProfiles: expect.stringMatching(/null/i) }),
      }),
    );

    // 2. Create two synthetic articles without historicalProfiles; track each ID immediately for cleanup.
    const a = await publish(db, editionInput(syntheticEdition("sample-a")));
    ids.push(a.id);
    const b = await publish(db, editionInput(syntheticEdition("sample-b")));
    ids.push(b.id);
    expect(a.historicalProfiles).toBeNull();

    // 3. Create owned PENDING image, owned READY image, and foreign READY image.
    const pendingId = (await issueIntent(db, {
      traditionId: a.id, sizeBytes: 10, mediaType: "IMAGE", mimeType: "image/jpeg", altText: "Chờ duyệt",
    }, store)).data.mediaId;
    const readyId = (await issueIntent(db, {
      traditionId: a.id, sizeBytes: 10, mediaType: "IMAGE", mimeType: "image/jpeg", altText: "Ảnh mẫu A",
    }, store)).data.mediaId;
    const foreignId = (await issueIntent(db, {
      traditionId: b.id, sizeBytes: 10, mediaType: "IMAGE", mimeType: "image/jpeg", altText: "Ảnh bài B",
    }, store)).data.mediaId;
    await completeMedia(db, readyId, store, a.id);
    await completeMedia(db, foreignId, store, b.id);

    // 4. Reject non-READY and foreign portrait mediaId.
    await expect(publish(
      db,
      editionInput(syntheticEdition("sample-a", { historicalProfiles: [profile(pendingId)] })),
      { id: a.id, version: a.updatedAt.toISOString() },
    )).rejects.toMatchObject({ status: 400 });

    await expect(publish(
      db,
      editionInput(syntheticEdition("sample-a", { historicalProfiles: [profile(foreignId)] })),
      { id: a.id, version: a.updatedAt.toISOString() },
    )).rejects.toMatchObject({ status: 400 });

    // 5. Accept owned READY IMAGE.
    const withProfile = await publish(
      db,
      editionInput(syntheticEdition("sample-a", { historicalProfiles: [profile(readyId)] })),
      { id: a.id, version: a.updatedAt.toISOString() },
    );
    expect(withProfile.historicalProfiles).toHaveLength(1);
    expect(withProfile.historicalProfiles?.[0].mediaId).toBe(readyId);

    // 6. Stale version must fail with 409 CONFLICT.
    await expect(publish(
      db,
      editionInput(syntheticEdition("sample-a", { historicalProfiles: [] })),
      { id: a.id, version: a.updatedAt.toISOString() },
    )).rejects.toMatchObject({ status: 409 });

    // 7. PATCH omitting historicalProfiles preserves existing DB value.
    const kept = await publish(
      db,
      editionInput(syntheticEdition("sample-a")),
      { id: a.id, version: withProfile.updatedAt.toISOString() },
    );
    expect(kept.historicalProfiles).toHaveLength(1);
    expect(kept.historicalProfiles?.[0].mediaId).toBe(readyId);

    // 8. Deleted portrait media is hidden on detail/readings projection (no broken image).
    await db.siteMedia.update({ where: { id: readyId }, data: { objectDeletedAt: new Date() } });
    const afterDelete = await detail(db, a.id);
    expect(afterDelete.historicalProfiles?.[0].mediaId).toBeNull();
    const list = await readings(db);
    const readingA = list.find(item => !item.removed && item.slug === "sample-a");
    expect(readingA && !readingA.removed ? readingA.historicalProfiles[0].mediaId : undefined).toBeNull();

    // 9. Reject attaching deleted portrait media on update.
    await expect(publish(
      db,
      editionInput(syntheticEdition("sample-a", { historicalProfiles: [profile(readyId)] })),
      { id: a.id, version: kept.updatedAt.toISOString() },
    )).rejects.toMatchObject({ status: 400 });

    // 10. Explicit empty array [] intentionally clears historicalProfiles.
    const cleared = await publish(
      db,
      editionInput(syntheticEdition("sample-a", { historicalProfiles: [] })),
      { id: a.id, version: kept.updatedAt.toISOString() },
    );
    expect(cleared.historicalProfiles).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    try {
      if (ids.length) {
        await guard(db, testName);
        await db.siteMedia.deleteMany({ where: { traditionId: { in: ids } } });
        await db.traditionArticle.deleteMany({ where: { id: { in: ids } } });
      }
    } finally {
      await db.$disconnect();
    }
  }
});
