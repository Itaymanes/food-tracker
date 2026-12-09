import { describe, expect, it } from "vitest";
import { calorieTarget, MIN_TARGET, profileSchema } from "./profile";

describe("calorieTarget", () => {
  it("uses Mifflin–St Jeor, the activity factor and the goal", () => {
    // 10×80 + 6.25×180 − 5×35 + 5 = 1755; × 1.55 = 2720.25; − 500 = 2220
    expect(calorieTarget({ heightCm: 180, weightKg: 80, age: 35, sex: "male", activityLevel: "moderate", goal: "lose" })).toEqual({
      bmr: 1755,
      tdee: 2720,
      target: 2220,
    });
    // 10×60 + 6.25×165 − 5×30 − 161 = 1320.25; × 1.2 = 1584.3
    expect(calorieTarget({ heightCm: 165, weightKg: 60, age: 30, sex: "female", activityLevel: "sedentary", goal: "maintain" }).target).toBe(1580);
  });

  it("never goes below the minimum", () => {
    expect(calorieTarget({ heightCm: 150, weightKg: 45, age: 70, sex: "female", activityLevel: "sedentary", goal: "lose" }).target).toBe(MIN_TARGET);
  });
});

describe("profileSchema", () => {
  it("reads form values and rejects impossible ones", () => {
    const ok = profileSchema.safeParse({ heightCm: "180", weightKg: "80.5", birthYear: "1990", sex: "male", activityLevel: "light", goal: "gain" });
    expect(ok.success && ok.data.weightKg).toBe(80.5);
    expect(profileSchema.safeParse({ heightCm: "18", weightKg: "80", birthYear: "1990", sex: "male", activityLevel: "light", goal: "gain" }).success).toBe(false);
  });
});
