import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { detectLanguage } = await import("./llm");

describe("detectLanguage", () => {
  it("detects Hebrew, English and mixed text", () => {
    expect(detectLanguage("כוס מים, 3 מלפפונים")).toBe("he");
    expect(detectLanguage("1 cup of water")).toBe("en");
    expect(detectLanguage("קפה עם oat milk וקרואסון")).toBe("he");
    expect(detectLanguage("latte with חלב")).toBe("en");
    expect(detectLanguage("123")).toBe("en");
  });
});
