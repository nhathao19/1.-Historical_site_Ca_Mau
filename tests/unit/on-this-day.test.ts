import { expect, test } from "vitest";
import { eventNote, matchesDay, selectEvents, vietnamDay } from "../../src/modules/learning/on-this-day";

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

function pick(now: string, ...dates: string[]) {
  return selectEvents(dates.map(dateLabel => ({ dateLabel })), new Date(now));
}

test("closest day wins, today takes priority and only three original labels are shown", () => {
  const now = "2026-12-30T05:00:00Z";
  expect(pick(now, "2020", "1/1", "31/12/2020")).toEqual({
    upcoming: "31/12", events: [{ dateLabel: "31/12/2020" }],
  });
  const today = pick(now, "31/12", "30/12/2001", "30/12/2002", "30/12/2003", "30/12/2004");
  expect(today.upcoming).toBeNull();
  expect(today.events.map(e => e.dateLabel)).toEqual(["30/12/2001", "30/12/2002", "30/12/2003"]);
  expect(pick(now, "12/2020", "31/11/2020")).toEqual({ events: [], upcoming: null });
});

test("wraps the Vietnamese year and skips 29 February in ordinary years", () => {
  expect(pick("2026-12-30T17:00:00Z", "30/12", "01/01").upcoming).toBe("01/01");
  expect(pick("2026-02-28T00:00:00Z", "29/02/2024", "1/3").upcoming).toBe("01/03");
  expect(pick("2028-02-28T00:00:00Z", "29/02/2024", "1/3").upcoming).toBe("29/02");
  expect(pick("2028-02-28T17:00:00Z", "29/02/2024", "1/3").upcoming).toBeNull();
});
