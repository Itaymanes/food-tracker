import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { readDay, readToken } = await import("./garmin");
process.env.APP_SECRET_KEY = Buffer.alloc(32, 7).toString("base64");
const { open, seal } = await import("./secret-box");

describe("readToken", () => {
  it("takes the OAuth2 field, a camelCase field, or a bare token", () => {
    expect(readToken('{"access_token":"abc","expires_in":86400}')).toBe("abc");
    expect(readToken('{"accessToken":"xyz"}')).toBe("xyz");
    expect(readToken("eyJhbGciOi.payload.sig\n")).toBe("eyJhbGciOi.payload.sig");
    expect(readToken('{"error":"nope"}')).toBeNull();
    expect(readToken("<html> error page </html>")).toBeNull();
  });
});

describe("secret box", () => {
  it("round-trips and never stores the plain key", () => {
    const sealed = seal("my-garmin-key");
    expect(sealed).not.toContain("my-garmin-key");
    expect(open(sealed)).toBe("my-garmin-key");
    expect(seal("my-garmin-key")).not.toBe(sealed);
  });
  it("rejects a tampered value", () => {
    const [v, iv, tag, data] = seal("k").split(".");
    expect(() => open([v, iv, tag, data.slice(0, -2) + (data.endsWith("A") ? "BB" : "AA")].join("."))).toThrow();
  });
});

describe("readDay", () => {
  it("takes steps and calories burned, rounded", () => {
    expect(readDay({ totalSteps: 3864, dailyStepGoal: 8000, totalKilocalories: 1520.6, activeKilocalories: 310.2 })).toEqual({
      steps: 3864,
      stepGoal: 8000,
      totalKcal: 1521,
      activeKcal: 310,
    });
  });
  it("is null when Garmin has nothing for the day", () => {
    expect(readDay({ calendarDate: "2026-12-25" })).toBeNull();
    expect(readDay(null)).toBeNull();
  });
});
