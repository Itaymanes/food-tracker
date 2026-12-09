import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { basisText } = await import("./llm");

describe("basisText", () => {
  it("keeps the model's amount and adds the energy density", () => {
    expect(basisText("1 tbsp olive oil ≈ 13.5 g", 13.5, 884)).toBe("1 tbsp olive oil ≈ 13.5 g · 884 kcal/100 g");
  });
  it("adds the weight when the note has no number", () => {
    expect(basisText("medium banana", 118.4, 89.2)).toBe("medium banana ≈ 118 g · 89 kcal/100 g");
  });
  it("writes the Hebrew line in Hebrew", () => {
    expect(basisText("כף שמן זית ≈ 13.5 גרם", 13.5, 884, "he")).toBe("כף שמן זית ≈ 13.5 גרם · 884 קק״ל ל־100 גרם");
  });
});
