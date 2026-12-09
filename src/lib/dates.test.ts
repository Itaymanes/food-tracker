import { describe, expect, it } from "vitest";
import { addDays, isIsoDate, localDate } from "./dates";

describe("localDate (Asia/Jerusalem)", () => {
  it("counts 23:30 Israel time as that day, though UTC is a day earlier/later", () => {
    // 2026-12-08 23:30 Israel (UTC+2) = 21:30 UTC same day
    expect(localDate(new Date("2026-12-08T21:30:00Z"))).toBe("2026-12-08");
    // 2026-12-09 00:30 Israel = 2026-12-08 22:30 UTC
    expect(localDate(new Date("2026-12-08T22:30:00Z"))).toBe("2026-12-09");
  });
  it("handles summer time (UTC+3)", () => {
    // 2026-07-01 00:30 Israel = 2026-06-30 21:30 UTC
    expect(localDate(new Date("2026-06-30T21:30:00Z"))).toBe("2026-07-01");
  });
});

describe("addDays", () => {
  it("crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("validates dates", () => {
    expect(isIsoDate("2026-12-09")).toBe(true);
    expect(isIsoDate("2026-13-40")).toBe(false);
    expect(isIsoDate("yesterday")).toBe(false);
  });
});
