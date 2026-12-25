import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { articleInput } from "../../src/modules/sites/admin-input";
import { safeSource } from "../../src/modules/sites/article";

test.each(["javascript:alert(1)", "//bad.test", "http://bad.test", "https://user:x@bad.test", "https://bad.test/\nq"])("reject source %s", source => {
  expect(safeSource(source)).toBe(false);
  expect(() => articleInput({ sections: [], placements: [{ mediaId: randomUUID(), target: "gallery", source }] })).toThrow();
});

test("reject duplicate files, multiple heroes and unknown markup fields", () => {
  const p = { mediaId: randomUUID(), target: "hero", source: "https://source.test/image" };
  expect(safeSource(p.source)).toBe(true);
  for (const second of [{ ...p, target: "gallery" }, { ...p, mediaId: randomUUID() }])
    expect(() => articleInput({ sections: [], placements: [p, second] })).toThrow();
  expect(() => articleInput({ sections: [], placements: [], html: "<script>" })).toThrow();
});
