import { describe, expect, it } from "vitest";
import { weekStart, weekStats, type DayTotals } from "./week";

const day = (date: string, kcal: number, meals = 1): DayTotals => ({ date, kcal, protein: kcal / 20, carbs: kcal / 10, fat: kcal / 40, meals });

describe("weekStart", () => {
  it("goes back to Sunday", () => {
    expect(weekStart("2026-12-09")).toBe("2026-12-06"); // Wednesday
    expect(weekStart("2026-12-06")).toBe("2026-12-06"); // Sunday
    expect(weekStart("2026-12-12")).toBe("2026-12-06"); // Saturday
    expect(weekStart("2027-01-01")).toBe("2026-12-27"); // across the year
  });
});

describe("weekStats", () => {
  it("averages over logged days only and finds the highest and lowest", () => {
    const s = weekStats([day("2026-12-06", 2000), day("2026-12-07", 0, 0), day("2026-12-08", 1600), day("2026-12-09", 2400)]);
    expect(s).toMatchObject({ total: 6000, loggedDays: 3, avgKcal: 2000, avgMacros: { protein: 100, carbs: 200, fat: 50 } });
    expect(s.highest?.date).toBe("2026-12-09");
    expect(s.lowest?.date).toBe("2026-12-08");
  });

  it("has no highest or lowest with fewer than two logged days", () => {
    expect(weekStats([day("2026-12-06", 1800)])).toMatchObject({ avgKcal: 1800, highest: null, lowest: null });
    expect(weekStats([])).toMatchObject({ total: 0, loggedDays: 0, avgKcal: 0 });
  });
});
