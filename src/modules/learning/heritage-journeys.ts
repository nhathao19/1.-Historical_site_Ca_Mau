import type { HeritageCollectionItem } from "../sites/heritage-collections";

export const JOURNEY_PROGRESS_STORAGE_KEY = "camau-heritage-journey-progress:v1";
export const JOURNEY_PROGRESS_VERSION = 1;

export type HeritageJourneyDefinition = {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly summary: string;
  readonly themeLabel: string;
  readonly stopSlugs: readonly string[];
};

/**
 * Curated virtual learning journeys backed strictly by verified public slugs in
 * HERITAGE_COLLECTION_REGISTRY. These are thematic study sequences — never
 * real-world routing itineraries, directions, coordinates, or active unit data.
 */
export const HERITAGE_JOURNEYS: readonly HeritageJourneyDefinition[] = [
  {
    id: "dau-an-lich-su",
    title: "Dấu ấn lịch sử",
    subtitle: "Hành trình học tập ảo về các địa chỉ lịch sử đã xác minh",
    summary:
      "Tìm hiểu chuỗi di tích lịch sử quốc gia đặc biệt và cấp tỉnh gắn với hành trình bảo vệ, xây dựng quê hương Cà Mau qua tư liệu công khai.",
    themeLabel: "Lịch sử",
    stopSlugs: [
      "ben-vam-lung",
      "can-cu-cai-chanh",
      "can-cu-tinh-uy-lung-la-nha-the",
      "dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau",
    ],
  },
  {
    id: "van-hoa-kien-truc",
    title: "Di sản văn hóa & kiến trúc",
    subtitle: "Tuyển tập công trình kiến trúc nghệ thuật và văn hóa công khai",
    summary:
      "Khám phá nét đa dạng về kiến trúc cổ, đình miếu và không gian văn hóa tiêu biểu đã được xếp hạng trong bộ sưu tập di tích.",
    themeLabel: "Văn hóa · Kiến trúc",
    stopSlugs: [
      "thap-co-vinh-hung",
      "thanh-hoang-co-mieu-chua-minh",
      "phuoc-duc-co-mieu-chua-bang",
      "mieu-ong-bon-tra-kha",
      "dinh-tan-hung-bac-lieu",
      "thien-hau-cung-bac-lieu",
      "nha-cong-tu-bac-lieu",
    ],
  },
  {
    id: "kham-pha-luong-the-tran",
    title: "Khám phá Lương Thế Trân",
    subtitle: "Chuyên đề di tích cấp tỉnh tại địa bàn Lương Thế Trân",
    summary:
      "Hai hồ sơ di tích lịch sử cấp tỉnh đã xác minh tại xã Lương Thế Trân, phục vụ học tập truyền thống địa phương cho đoàn viên và người học.",
    themeLabel: "Chuyên đề địa phương",
    stopSlugs: [
      "can-cu-tinh-uy-lung-la-nha-the",
      "dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau",
    ],
  },
] as const;

const JOURNEY_BY_ID = new Map<string, HeritageJourneyDefinition>(
  HERITAGE_JOURNEYS.map(journey => [journey.id, journey]),
);

export function getJourneyById(id: string | null | undefined): HeritageJourneyDefinition | null {
  if (typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!trimmed) return null;
  return JOURNEY_BY_ID.get(trimmed) ?? null;
}

export type ResolvedJourney = {
  journey: HeritageJourneyDefinition;
  stops: HeritageCollectionItem[];
  missingSlugs: string[];
};

export function indexCollectionsBySlug(
  items: readonly HeritageCollectionItem[],
): Map<string, HeritageCollectionItem> {
  const map = new Map<string, HeritageCollectionItem>();
  for (const item of items) {
    if (!map.has(item.slug)) {
      map.set(item.slug, item);
    }
  }
  return map;
}

/**
 * Joins a journey's curated slugs with verified public API records.
 * Missing slugs are recorded transparently and never fabricated.
 */
export function resolveJourneyStops(
  journey: HeritageJourneyDefinition,
  itemsBySlug: ReadonlyMap<string, HeritageCollectionItem>,
): ResolvedJourney {
  const stops: HeritageCollectionItem[] = [];
  const missingSlugs: string[] = [];

  for (const slug of journey.stopSlugs) {
    const found = itemsBySlug.get(slug);
    if (found) {
      stops.push(found);
    } else {
      missingSlugs.push(slug);
    }
  }

  return { journey, stops, missingSlugs };
}

export type JourneyProgressEntry = {
  currentIndex: number;
  completed: boolean;
  visitedCount: number;
};

export type JourneyProgressStoreV1 = {
  version: typeof JOURNEY_PROGRESS_VERSION;
  entries: Record<string, JourneyProgressEntry>;
};

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function clampJourneyIndex(index: number, stopCount: number): number {
  if (!Number.isFinite(stopCount) || stopCount <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  const intIndex = Math.trunc(index);
  if (intIndex < 0) return 0;
  if (intIndex >= stopCount) return stopCount - 1;
  return intIndex;
}

function isValidProgressEntry(raw: unknown): raw is JourneyProgressEntry {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  return (
    typeof rec.currentIndex === "number" &&
    Number.isInteger(rec.currentIndex) &&
    rec.currentIndex >= 0 &&
    typeof rec.completed === "boolean" &&
    typeof rec.visitedCount === "number" &&
    Number.isInteger(rec.visitedCount) &&
    rec.visitedCount >= 0
  );
}

export function loadJourneyProgressMap(
  storage: StorageLike | null = getDefaultStorage(),
): { entries: Record<string, JourneyProgressEntry>; storageBlocked: boolean } {
  if (!storage) {
    return { entries: {}, storageBlocked: false };
  }
  try {
    const raw = storage.getItem(JOURNEY_PROGRESS_STORAGE_KEY);
    if (!raw) return { entries: {}, storageBlocked: false };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { entries: {}, storageBlocked: false };
    }
    const store = parsed as Record<string, unknown>;
    if (store.version !== JOURNEY_PROGRESS_VERSION) {
      return { entries: {}, storageBlocked: false };
    }
    if (typeof store.entries !== "object" || store.entries === null || Array.isArray(store.entries)) {
      return { entries: {}, storageBlocked: false };
    }
    const rawEntries = store.entries as Record<string, unknown>;
    const clean: Record<string, JourneyProgressEntry> = {};
    for (const key of Object.keys(rawEntries)) {
      // Only restore progress for known journey IDs; ignore stale or forged keys.
      if (!JOURNEY_BY_ID.has(key)) continue;
      const candidate = rawEntries[key];
      if (isValidProgressEntry(candidate)) {
        clean[key] = {
          currentIndex: candidate.currentIndex,
          completed: candidate.completed,
          visitedCount: candidate.visitedCount,
        };
      }
    }
    return { entries: clean, storageBlocked: false };
  } catch {
    return { entries: {}, storageBlocked: true };
  }
}

export function saveJourneyProgressMap(
  entries: Record<string, JourneyProgressEntry>,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const sanitized: Record<string, JourneyProgressEntry> = {};
    for (const key of Object.keys(entries)) {
      if (!JOURNEY_BY_ID.has(key)) continue;
      const entry = entries[key];
      if (!isValidProgressEntry(entry)) continue;
      sanitized[key] = entry;
    }
    const payload: JourneyProgressStoreV1 = {
      version: JOURNEY_PROGRESS_VERSION,
      entries: sanitized,
    };
    storage.setItem(JOURNEY_PROGRESS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function computeJourneyProgress(
  entry: JourneyProgressEntry | undefined,
  stopCount: number,
): {
  started: boolean;
  completed: boolean;
  currentIndex: number;
  displayStep: number;
  percent: number;
} {
  if (stopCount <= 0) {
    return { started: false, completed: false, currentIndex: 0, displayStep: 0, percent: 0 };
  }
  if (!entry) {
    return { started: false, completed: false, currentIndex: 0, displayStep: 0, percent: 0 };
  }
  const currentIndex = clampJourneyIndex(entry.currentIndex, stopCount);
  const completed = entry.completed;
  const visited = completed
    ? stopCount
    : Math.max(currentIndex + 1, clampJourneyIndex(entry.visitedCount - 1, stopCount) + 1);
  const boundedVisited = Math.min(stopCount, Math.max(1, visited));
  const percent = Math.round((boundedVisited / stopCount) * 100);
  return {
    started: true,
    completed,
    currentIndex,
    displayStep: boundedVisited,
    percent,
  };
}

export function formatSourceCitation(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export const CURATED_DECK_ID = "bo-suu-tap-cong-khai";

export type PresentationParamResult = {
  deckId: string | null;
  invalid: boolean;
};

/**
 * Validates `?journey=` query param for `/trinh-chieu`.
 * Accepts any known journey id or CURATED_DECK_ID.
 * Duplicate, empty, or unknown values fall back to the selector screen with `invalid: true`.
 */
export function validatePresentationParams(
  params: Pick<URLSearchParams, "getAll">,
): PresentationParamResult {
  const values = params.getAll("journey");
  if (values.length === 0) {
    return { deckId: null, invalid: false };
  }
  if (values.length > 1) {
    return { deckId: null, invalid: true };
  }
  const raw = values[0]?.trim() ?? "";
  if (!raw) {
    return { deckId: null, invalid: true };
  }
  if (raw === CURATED_DECK_ID) {
    return { deckId: CURATED_DECK_ID, invalid: false };
  }
  const journey = getJourneyById(raw);
  if (!journey) {
    return { deckId: null, invalid: true };
  }
  return { deckId: journey.id, invalid: false };
}

export type PresentationDeck = {
  id: string;
  title: string;
  subtitle: string;
  slides: HeritageCollectionItem[];
  missingSlugs: string[];
  isJourney: boolean;
};

export function buildPresentationDeck(
  items: readonly HeritageCollectionItem[],
  deckId: string | null,
): PresentationDeck | null {
  if (!deckId) return null;
  if (deckId === CURATED_DECK_ID) {
    return {
      id: CURATED_DECK_ID,
      title: "Bộ sưu tập công khai",
      subtitle: "Tuyển tập các di tích lịch sử, văn hóa và kiến trúc đã xác minh",
      slides: [...items],
      missingSlugs: [],
      isJourney: false,
    };
  }
  const journey = getJourneyById(deckId);
  if (!journey) return null;
  const resolved = resolveJourneyStops(journey, indexCollectionsBySlug(items));
  return {
    id: journey.id,
    title: journey.title,
    subtitle: journey.subtitle,
    slides: resolved.stops,
    missingSlugs: resolved.missingSlugs,
    isJourney: true,
  };
}

export type PresentationKeyAction =
  | { type: "next" }
  | { type: "prev" }
  | { type: "first" }
  | { type: "last" }
  | { type: "exit" }
  | null;

export type KeyboardTargetLike = {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
} | null;

const IGNORED_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "SUMMARY"]);

export function shouldHandlePresentationKey(target: EventTarget | KeyboardTargetLike): boolean {
  if (!target || typeof target !== "object") return true;
  const el = target as KeyboardTargetLike;
  if (el?.isContentEditable) return false;
  const tag = typeof el?.tagName === "string" ? el.tagName.toUpperCase() : "";
  if (IGNORED_TAGS.has(tag)) return false;
  const role = typeof el?.getAttribute === "function" ? el.getAttribute("role") : null;
  if (role === "button" || role === "link" || role === "textbox" || role === "combobox") {
    return false;
  }
  return true;
}

export function getPresentationKeyAction(key: string): PresentationKeyAction {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
    case " ":
    case "Spacebar":
      return { type: "next" };
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
      return { type: "prev" };
    case "Home":
      return { type: "first" };
    case "End":
      return { type: "last" };
    case "Escape":
      return { type: "exit" };
    default:
      return null;
  }
}

export function applyPresentationAction(
  action: Exclude<PresentationKeyAction, null | { type: "exit" }>,
  currentIndex: number,
  totalSlides: number,
): number {
  if (totalSlides <= 0) return 0;
  switch (action.type) {
    case "next":
      return clampJourneyIndex(currentIndex + 1, totalSlides);
    case "prev":
      return clampJourneyIndex(currentIndex - 1, totalSlides);
    case "first":
      return 0;
    case "last":
      return totalSlides - 1;
  }
}

export function isFullscreenSupported(
  doc: { fullscreenEnabled?: boolean } | null | undefined,
  el: { requestFullscreen?: unknown } | null | undefined,
): boolean {
  return Boolean(
    doc &&
      doc.fullscreenEnabled !== false &&
      el &&
      typeof el.requestFullscreen === "function",
  );
}
