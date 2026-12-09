import { describe, expect, it } from "vitest";
import { isZeroKcal, zeroEstimate } from "./zero";

describe("zero-calorie shortcut", () => {
  it("matches water in English and Hebrew", () => {
    expect(isZeroKcal({ name: "water", nameEn: "water" })).toBe(true);
    expect(isZeroKcal({ name: "מים", nameEn: "water" })).toBe(true);
    expect(isZeroKcal({ name: "מים מוגזים", nameEn: null })).toBe(true);
  });
  it("does not match drinks with calories", () => {
    expect(isZeroKcal({ name: "coconut water", nameEn: "coconut water" })).toBe(false);
    expect(isZeroKcal({ name: "water", nameEn: "water", variant: "with lemon and sugar" })).toBe(false);
    expect(isZeroKcal({ name: "milk", nameEn: "milk" })).toBe(false);
  });
  it("estimates the volume", () => {
    expect(zeroEstimate({ name: "water", quantity: 2, unit: "cups" })).toMatchObject({ kcal: 0, gramsEstimate: 480 });
    expect(zeroEstimate({ name: "מים", quantity: 1, unit: "ליטר" })).toMatchObject({ gramsEstimate: 1000 });
  });
});
