import { describe, expect, it } from "vitest";
import { profileSchema } from "./profile";

describe("profileSchema", () => {
  it("reads the form, weight optional", () => {
    expect(profileSchema.parse({ dailyTargetKcal: "2100", weightKg: "80.5" })).toEqual({ dailyTargetKcal: 2100, weightKg: 80.5 });
    expect(profileSchema.parse({ dailyTargetKcal: "2100", weightKg: "" })).toEqual({ dailyTargetKcal: 2100 });
  });
  it("rejects impossible targets", () => {
    expect(profileSchema.safeParse({ dailyTargetKcal: "50" }).success).toBe(false);
    expect(profileSchema.safeParse({ dailyTargetKcal: "" }).success).toBe(false);
  });
});
