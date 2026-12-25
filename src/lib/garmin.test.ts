import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { readToken } = await import("./garmin");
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
