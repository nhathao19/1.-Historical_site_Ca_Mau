import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  applyPresentationAction,
  buildPresentationDeck,
  clampJourneyIndex,
  computeJourneyProgress,
  CURATED_DECK_ID,
  formatSourceCitation,
  getJourneyById,
  getPresentationKeyAction,
  HERITAGE_JOURNEYS,
  indexCollectionsBySlug,
  isFullscreenSupported,
  JOURNEY_PROGRESS_STORAGE_KEY,
  JOURNEY_PROGRESS_VERSION,
  loadJourneyProgressMap,
  resolveJourneyStops,
  saveJourneyProgressMap,
  shouldHandlePresentationKey,
  validatePresentationParams,
  type StorageLike,
} from "../../src/modules/learning/heritage-journeys";
import {
  HERITAGE_COLLECTION_REGISTRY,
  type HeritageCollectionItem,
} from "../../src/modules/sites/heritage-collections";

function makeItem(slug: string, name = `Di tích ${slug}`): HeritageCollectionItem {
  return {
    slug,
    name,
    introduction: `Tóm tắt mẫu cho ${slug}.`,
    commune: { slug: "xa-mau", name: "Xã Mẫu" },
    rank: "provincial",
    rankLabel: "Di tích cấp tỉnh",
    theme: "history",
    themeLabel: "Lịch sử",
    source: "https://baocamau.vn/mau",
    themeSource: "https://baocamau.vn/mau",
    rankNote: "QĐ mẫu",
    coverImageUrl: null,
  };
}

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createBlockedStorage(): StorageLike {
  return {
    getItem() {
      throw new Error("SecurityError: storage blocked");
    },
    setItem() {
      throw new Error("SecurityError: storage blocked");
    },
  };
}

describe("HERITAGE_JOURNEYS registry integrity", () => {
  test("defines 3 unique journeys using strictly verified HERITAGE_COLLECTION_REGISTRY slugs", () => {
    expect(HERITAGE_JOURNEYS.length).toBe(3);
    const ids = new Set<string>();

    for (const journey of HERITAGE_JOURNEYS) {
      expect(ids.has(journey.id)).toBe(false);
      ids.add(journey.id);
      expect(journey.stopSlugs.length).toBeGreaterThanOrEqual(2);

      const seenSlugs = new Set<string>();
      for (const slug of journey.stopSlugs) {
        expect(seenSlugs.has(slug)).toBe(false);
        seenSlugs.add(slug);
        expect(Object.prototype.hasOwnProperty.call(HERITAGE_COLLECTION_REGISTRY, slug)).toBe(true);
      }
    }

    expect(ids.has("dau-an-lich-su")).toBe(true);
    expect(ids.has("van-hoa-kien-truc")).toBe(true);
    expect(ids.has("kham-pha-luong-the-tran")).toBe(true);
  });

  test("getJourneyById rejects unknown, empty, and prototype keys", () => {
    expect(getJourneyById("dau-an-lich-su")?.id).toBe("dau-an-lich-su");
    expect(getJourneyById("  kham-pha-luong-the-tran  ")?.id).toBe("kham-pha-luong-the-tran");
    expect(getJourneyById("khong-ton-tai")).toBeNull();
    expect(getJourneyById("trung-doan-896")).toBeNull();
    expect(getJourneyById("")).toBeNull();
    expect(getJourneyById("   ")).toBeNull();
    expect(getJourneyById(null)).toBeNull();
    expect(getJourneyById(undefined)).toBeNull();
    expect(getJourneyById("constructor")).toBeNull();
    expect(getJourneyById("toString")).toBeNull();
    expect(getJourneyById("__proto__")).toBeNull();
  });
});

describe("resolveJourneyStops and buildPresentationDeck", () => {
  test("resolves present stops in order and reports missing slugs without fabricating data", () => {
    const journey = getJourneyById("dau-an-lich-su")!;
    const items = [
      makeItem("can-cu-cai-chanh", "Căn cứ Cái Chanh"),
      makeItem("ben-vam-lung", "Bến Vàm Lũng"),
    ];
    const resolved = resolveJourneyStops(journey, indexCollectionsBySlug(items));

    expect(resolved.stops.map(s => s.slug)).toEqual(["ben-vam-lung", "can-cu-cai-chanh"]);
    expect(resolved.missingSlugs).toEqual([
      "can-cu-tinh-uy-lung-la-nha-the",
      "dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau",
    ]);
  });

  test("returns empty stops when no public API items match", () => {
    const journey = getJourneyById("kham-pha-luong-the-tran")!;
    const resolved = resolveJourneyStops(journey, indexCollectionsBySlug([]));
    expect(resolved.stops).toEqual([]);
    expect(resolved.missingSlugs).toEqual(journey.stopSlugs);
  });

  test("builds curated collection deck or validated journey deck", () => {
    const items = [
      makeItem("can-cu-tinh-uy-lung-la-nha-the"),
      makeItem("dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau"),
      makeItem("ben-vam-lung"),
    ];

    const curated = buildPresentationDeck(items, CURATED_DECK_ID);
    expect(curated?.isJourney).toBe(false);
    expect(curated?.slides.map(s => s.slug)).toEqual(items.map(i => i.slug));

    const journeyDeck = buildPresentationDeck(items, "kham-pha-luong-the-tran");
    expect(journeyDeck?.isJourney).toBe(true);
    expect(journeyDeck?.slides.map(s => s.slug)).toEqual([
      "can-cu-tinh-uy-lung-la-nha-the",
      "dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau",
    ]);
    expect(journeyDeck?.missingSlugs).toEqual([]);

    expect(buildPresentationDeck(items, "invalid-id")).toBeNull();
    expect(buildPresentationDeck(items, null)).toBeNull();
  });
});

describe("validatePresentationParams", () => {
  test("accepts valid journey or curated id and flags invalid/duplicate/empty params", () => {
    expect(validatePresentationParams(new URLSearchParams())).toEqual({
      deckId: null,
      invalid: false,
    });
    expect(validatePresentationParams(new URLSearchParams({ journey: "dau-an-lich-su" }))).toEqual({
      deckId: "dau-an-lich-su",
      invalid: false,
    });
    expect(validatePresentationParams(new URLSearchParams({ journey: CURATED_DECK_ID }))).toEqual({
      deckId: CURATED_DECK_ID,
      invalid: false,
    });
    expect(validatePresentationParams(new URLSearchParams({ journey: "unknown-slug" }))).toEqual({
      deckId: null,
      invalid: true,
    });
    expect(validatePresentationParams(new URLSearchParams({ journey: "" }))).toEqual({
      deckId: null,
      invalid: true,
    });
    expect(
      validatePresentationParams(
        new URLSearchParams([
          ["journey", "dau-an-lich-su"],
          ["journey", "van-hoa-kien-truc"],
        ]),
      ),
    ).toEqual({
      deckId: null,
      invalid: true,
    });
  });
});

describe("Journey progress storage and calculations", () => {
  test("saves and restores versioned progress while stripping unknown keys", () => {
    const storage = createMemoryStorage();
    const ok = saveJourneyProgressMap(
      {
        "dau-an-lich-su": { currentIndex: 2, completed: false, visitedCount: 3 },
        "forged-key": { currentIndex: 0, completed: true, visitedCount: 1 },
      },
      storage,
    );
    expect(ok).toBe(true);

    const raw = JSON.parse(storage.store.get(JOURNEY_PROGRESS_STORAGE_KEY) ?? "{}");
    expect(raw.version).toBe(JOURNEY_PROGRESS_VERSION);
    expect(Object.keys(raw.entries)).toEqual(["dau-an-lich-su"]);

    const restored = loadJourneyProgressMap(storage);
    expect(restored.storageBlocked).toBe(false);
    expect(restored.entries).toEqual({
      "dau-an-lich-su": { currentIndex: 2, completed: false, visitedCount: 3 },
    });
  });

  test("ignores wrong schema version, corrupt JSON, and invalid entry shapes", () => {
    const storage = createMemoryStorage();
    storage.store.set(JOURNEY_PROGRESS_STORAGE_KEY, "{not-valid-json");
    expect(loadJourneyProgressMap(storage)).toEqual({ entries: {}, storageBlocked: true });

    storage.store.set(
      JOURNEY_PROGRESS_STORAGE_KEY,
      JSON.stringify({ version: 999, entries: { "dau-an-lich-su": { currentIndex: 1, completed: false, visitedCount: 2 } } }),
    );
    expect(loadJourneyProgressMap(storage)).toEqual({ entries: {}, storageBlocked: false });

    storage.store.set(
      JOURNEY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: JOURNEY_PROGRESS_VERSION,
        entries: {
          "dau-an-lich-su": { currentIndex: -1, completed: false, visitedCount: 1 },
          "kham-pha-luong-the-tran": { currentIndex: 0, completed: "yes", visitedCount: 1 },
        },
      }),
    );
    expect(loadJourneyProgressMap(storage)).toEqual({ entries: {}, storageBlocked: false });
  });

  test("handles blocked localStorage gracefully without throwing", () => {
    const blocked = createBlockedStorage();
    expect(loadJourneyProgressMap(blocked)).toEqual({ entries: {}, storageBlocked: true });
    expect(
      saveJourneyProgressMap(
        { "dau-an-lich-su": { currentIndex: 0, completed: false, visitedCount: 1 } },
        blocked,
      ),
    ).toBe(false);
  });

  test("clamps indices and computes progress x/n accurately", () => {
    expect(clampJourneyIndex(-3, 4)).toBe(0);
    expect(clampJourneyIndex(99, 4)).toBe(3);
    expect(clampJourneyIndex(Number.NaN, 4)).toBe(0);
    expect(clampJourneyIndex(1, 0)).toBe(0);

    expect(computeJourneyProgress(undefined, 4)).toEqual({
      started: false,
      completed: false,
      currentIndex: 0,
      displayStep: 0,
      percent: 0,
    });
    expect(computeJourneyProgress({ currentIndex: 10, completed: false, visitedCount: 2 }, 4)).toEqual({
      started: true,
      completed: false,
      currentIndex: 3,
      displayStep: 4,
      percent: 100,
    });
    expect(computeJourneyProgress({ currentIndex: 1, completed: true, visitedCount: 4 }, 4)).toEqual({
      started: true,
      completed: true,
      currentIndex: 1,
      displayStep: 4,
      percent: 100,
    });
  });
});

describe("Presentation keyboard, source citation, and fullscreen helpers", () => {
  test("maps navigation keys and clamps slide transitions", () => {
    expect(getPresentationKeyAction("ArrowRight")).toEqual({ type: "next" });
    expect(getPresentationKeyAction(" ")).toEqual({ type: "next" });
    expect(getPresentationKeyAction("ArrowLeft")).toEqual({ type: "prev" });
    expect(getPresentationKeyAction("Home")).toEqual({ type: "first" });
    expect(getPresentationKeyAction("End")).toEqual({ type: "last" });
    expect(getPresentationKeyAction("Escape")).toEqual({ type: "exit" });
    expect(getPresentationKeyAction("Enter")).toBeNull();

    expect(applyPresentationAction({ type: "next" }, 0, 3)).toBe(1);
    expect(applyPresentationAction({ type: "next" }, 2, 3)).toBe(2);
    expect(applyPresentationAction({ type: "prev" }, 0, 3)).toBe(0);
    expect(applyPresentationAction({ type: "prev" }, 2, 3)).toBe(1);
    expect(applyPresentationAction({ type: "first" }, 2, 3)).toBe(0);
    expect(applyPresentationAction({ type: "last" }, 0, 3)).toBe(2);
  });

  test("ignores keyboard shortcuts when focus is inside interactive elements", () => {
    expect(shouldHandlePresentationKey({ tagName: "BUTTON" })).toBe(false);
    expect(shouldHandlePresentationKey({ tagName: "INPUT" })).toBe(false);
    expect(shouldHandlePresentationKey({ tagName: "TEXTAREA" })).toBe(false);
    expect(shouldHandlePresentationKey({ tagName: "SELECT" })).toBe(false);
    expect(shouldHandlePresentationKey({ tagName: "A" })).toBe(false);
    expect(shouldHandlePresentationKey({ tagName: "DIV", isContentEditable: true })).toBe(false);
    expect(
      shouldHandlePresentationKey({ tagName: "DIV", getAttribute: () => "button" }),
    ).toBe(false);
    expect(shouldHandlePresentationKey({ tagName: "DIV" })).toBe(true);
    expect(shouldHandlePresentationKey(null)).toBe(true);
  });

  test("formats safe HTTPS source citations without creating external links", () => {
    expect(formatSourceCitation("https://www.baocamau.vn/bai-viet")).toBe("baocamau.vn");
    expect(formatSourceCitation("http://insecure.example.com")).toBeNull();
    expect(formatSourceCitation("javascript:alert(1)")).toBeNull();
    expect(formatSourceCitation(null)).toBeNull();
  });

  test("detects fullscreen capability safely", () => {
    expect(isFullscreenSupported({ fullscreenEnabled: true }, { requestFullscreen: () => {} })).toBe(true);
    expect(isFullscreenSupported({ fullscreenEnabled: false }, { requestFullscreen: () => {} })).toBe(false);
    expect(isFullscreenSupported({ fullscreenEnabled: true }, {})).toBe(false);
    expect(isFullscreenSupported(null, null)).toBe(false);
  });
});

describe("A-20 source, safety, nav, and stylesheet checks", () => {
  const journeyCss = readFileSync("src/modules/learning/heritage-journeys.module.css", "utf8");
  const presentationCss = readFileSync("src/modules/learning/presentation-mode.module.css", "utf8");
  const journeyTsx = readFileSync("src/modules/learning/heritage-journeys-view.tsx", "utf8");
  const presentationTsx = readFileSync("src/modules/learning/presentation-mode.tsx", "utf8");
  const extraNavTsx = readFileSync("src/modules/learning/extra-nav-links.tsx", "utf8");
  const shellTsx = readFileSync("src/modules/learning/shell.tsx", "utf8");

  test("stylesheets use zero remote URLs and respect prefers-reduced-motion", () => {
    for (const css of [journeyCss, presentationCss]) {
      expect(css).not.toMatch(/https:\/\//i);
      expect(css).not.toMatch(/@import\s+url\(/i);
      expect(css).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
      expect(css).toContain("transition-duration: 0.01ms !important");
    }
    expect(presentationCss).toContain("aspect-ratio: 16 / 9");
    expect(presentationCss).toContain(".stage:fullscreen");
    expect(presentationCss).toContain("height: 100vh;");
    expect(presentationCss).toContain("height: 100dvh;");
    expect(presentationCss).toContain("box-sizing: border-box;");
    expect(presentationCss).toContain("object-fit: contain;");
  });

  test("components avoid TraditionArticle, external links, and global theme mutation", () => {
    for (const code of [journeyTsx, presentationTsx]) {
      expect(code).not.toMatch(/TraditionArticle/i);
      expect(code).not.toMatch(/target="_blank"/);
      expect(code).not.toMatch(/https:\/\//i);
      expect(code).not.toMatch(/dataset\.theme/);
    }
    expect(presentationTsx).toContain("shouldHandlePresentationKey");
    expect(presentationTsx).toContain("isFullscreenSupported");
    expect(presentationTsx).not.toMatch(/eslint-disable/i);
    expect(journeyTsx).toContain("hành trình học tập ảo");
  });

  test("header exposes Hành trình and Trình chiếu with aria-current in desktop and mobile nav", () => {
    expect(extraNavTsx).toContain('href="/hanh-trinh"');
    expect(extraNavTsx).toContain('href="/trinh-chieu"');
    expect(extraNavTsx).toContain("Hành trình");
    expect(extraNavTsx).toContain("Trình chiếu");
    expect(extraNavTsx.match(/aria-current=/g)?.length).toBe(2);

    expect(shellTsx).toContain('href: "/hanh-trinh", label: "Hành trình"');
    expect(shellTsx).toContain('href: "/trinh-chieu", label: "Trình chiếu"');
    expect(shellTsx).toContain("<ExtraNavLinks");
  });
});
