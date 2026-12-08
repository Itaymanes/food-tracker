import { describe, expect, it } from "vitest";
import { localDate } from "./dates";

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
