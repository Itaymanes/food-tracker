import { describe, expect, it } from "vitest";
import { isEmailAllowed, parseAllowlist } from "./allowlist";

describe("allowlist", () => {
  const raw = " Owner@Gmail.com , friend@example.com,, ";
  it("normalizes case and whitespace", () => {
    expect(parseAllowlist(raw)).toEqual(new Set(["owner@gmail.com", "friend@example.com"]));
    expect(isEmailAllowed("OWNER@gmail.com", raw)).toBe(true);
  });
  it("rejects unknown, empty or missing emails", () => {
    expect(isEmailAllowed("stranger@gmail.com", raw)).toBe(false);
    expect(isEmailAllowed(null, raw)).toBe(false);
    expect(isEmailAllowed("owner@gmail.com", undefined)).toBe(false);
    expect(isEmailAllowed("", "")).toBe(false);
  });
});
