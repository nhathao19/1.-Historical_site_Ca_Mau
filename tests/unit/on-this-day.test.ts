import { expect, test } from "vitest";
import { eventNote, matchesDay, vietnamDay } from "../../src/modules/learning/on-this-day";

test("Vietnam midnight advances the calendar seven hours before UTC", () => {
  expect(vietnamDay(new Date("2024-02-28T16:59:59Z"))).toBe("28/02");
  expect(vietnamDay(new Date("2024-02-28T17:00:00Z"))).toBe("29/02");
});

test("matches only explicit valid dates, including Gregorian leap years", () => {
  for (const label of ["1/2", "01/02/1928", "1-2-2009", "1.02.1990"]) expect(matchesDay(label, "01/02")).toBe(true);
  for (const label of [null, "1928", "02/1928", "Tháng 2/1928", "1–2/2/1928", "01/02/1928–1930", "1/2 âm lịch", "2/1"])
    expect(matchesDay(label, "01/02")).toBe(false);
  expect(matchesDay("29/02/1900", "29/02")).toBe(false);
  expect(matchesDay("29/02/2000", "29/02")).toBe(true);
  expect(matchesDay("31/04/2024", "31/04")).toBe(false);
});

test("only explicit references to validated sources are linked", () => {
  const sources = "Ghi chú\nNguồn tham khảo\nhttps://example.org/a\nhttps://example.org/b";
  expect(eventNote("Mốc [2]", sources).sources.map(s => s.href)).toEqual(["https://example.org/b"]);
  expect(eventNote("Mốc", sources).sources).toEqual([]);
  expect(eventNote("Mốc [3]", sources).sources).toEqual([]);
  expect(eventNote("Mốc [1]", sources.replace("https:", "http:")).sources).toEqual([]);
});
