import { expect, test } from "vitest";
import { originals } from "../../src/modules/traditions/content";
import { editionInput } from "../../src/modules/traditions/input";
import {
  historicalProfilesInput,
  maxHistoricalProfiles,
  visibleProfiles,
  type HistoricalProfile,
} from "../../src/modules/traditions/profiles";

const id = (n: number) => "a1240000-0000-4000-8000-" + String(n).padStart(12, "0");

function sample(overrides: Partial<HistoricalProfile> = {}, index = 1): HistoricalProfile {
  return {
    id: id(index),
    role: "COMMAND",
    title: "Chức vụ lịch sử mẫu",
    name: "Nhân vật lịch sử mẫu " + index,
    period: "1960–1965",
    verification: "verified",
    note: "Ghi chú giáo dục mẫu.",
    source: "https://example.org/source-" + index,
    sortOrder: index - 1,
    mediaId: null,
    ...overrides,
  };
}

test("accepts valid COMMAND and POLITICAL profiles with independent sortOrder per group", () => {
  const result = historicalProfilesInput([
    sample({ role: "POLITICAL", name: "Nhân vật lịch sử mẫu B", sortOrder: 0 }, 2),
    sample({ role: "COMMAND", name: "Nhân vật lịch sử mẫu A", sortOrder: 0, verification: "provisional", mediaId: id(99) }, 1),
  ]);
  expect(result).toHaveLength(2);
  expect(result[0].role).toBe("COMMAND");
  expect(result[0].mediaId).toBe(id(99));
  expect(result[1].role).toBe("POLITICAL");
});

test("rejects more than 60 profiles, duplicate IDs, duplicate sortOrder in same group, and invalid values", () => {
  const tooMany = Array.from({ length: maxHistoricalProfiles + 1 }, (_, i) => sample({ sortOrder: i }, i + 1));
  expect(() => historicalProfilesInput(tooMany)).toThrow();

  expect(() => historicalProfilesInput([sample({}, 1), sample({ sortOrder: 1 }, 1)])).toThrow();
  expect(() => historicalProfilesInput([sample({ sortOrder: 0 }, 1), sample({ sortOrder: 0 }, 2)])).toThrow();
  expect(() => historicalProfilesInput([sample({ sortOrder: -1 }, 1)])).toThrow();
  expect(() => historicalProfilesInput([sample({ role: "OTHER" as HistoricalProfile["role"] }, 1)])).toThrow();
  expect(() => historicalProfilesInput([sample({ verification: "draft" as HistoricalProfile["verification"] }, 1)])).toThrow();
  expect(() => historicalProfilesInput([sample({ title: "" }, 1)])).toThrow();
  expect(() => historicalProfilesInput([sample({ name: "" }, 1)])).toThrow();
  expect(() => historicalProfilesInput([sample({ period: "" }, 1)])).toThrow();
});

test("rejects unsafe source URLs, arbitrary portrait URLs, and extra personal fields", () => {
  for (const source of ["", "http://example.org", "javascript:alert(1)", "data:text/html,<script>"]) {
    expect(() => historicalProfilesInput([sample({ source }, 1)])).toThrow();
  }
  expect(() => historicalProfilesInput([sample({ mediaId: "https://example.org/photo.jpg" }, 1)])).toThrow();
  expect(() => historicalProfilesInput([{ ...sample({}, 1), phone: "0123" }])).toThrow();
  expect(() => historicalProfilesInput([{ ...sample({}, 1), address: "private" }])).toThrow();
  expect(() => historicalProfilesInput([{ ...sample({}, 1), email: "a@example.org" }])).toThrow();
});

test("editionInput omits historicalProfiles when absent, rejects explicit null (400), and accepts [] to clear", () => {
  const base = originals[0];
  const parsed = editionInput(base);
  expect("historicalProfiles" in parsed).toBe(false);

  expect(() => editionInput({ ...base, historicalProfiles: null })).toThrow(
    expect.objectContaining({
      status: 400,
      code: "VALIDATION_ERROR",
      fields: expect.objectContaining({ historicalProfiles: expect.stringMatching(/null/i) }),
    }),
  );

  const cleared = editionInput({ ...base, historicalProfiles: [] });
  expect(cleared.historicalProfiles).toEqual([]);

  const withProfiles = editionInput({ ...base, historicalProfiles: [sample({}, 1)] });
  expect(withProfiles.historicalProfiles).toHaveLength(1);
});

test("visibleProfiles hides invalid, non-READY, or VIDEO portrait media references", () => {
  const profiles = [
    sample({ mediaId: id(10) }, 1),
    sample({ mediaId: id(11) }, 2),
    sample({ mediaId: id(12) }, 3),
  ];
  const projected = visibleProfiles(profiles, [
    { id: id(10), type: "IMAGE", status: "READY", url: "https://media.example.org/ok.jpg" },
    { id: id(11), type: "VIDEO", status: "READY", url: "https://media.example.org/v.mp4" },
    { id: id(12), type: "IMAGE", status: "PENDING", url: null },
  ]);
  expect(projected[0].mediaId).toBe(id(10));
  expect(projected[1].mediaId).toBeNull();
  expect(projected[2].mediaId).toBeNull();
  expect(visibleProfiles({ invalid: true }, [])).toEqual([]);
});
