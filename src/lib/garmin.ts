import "server-only";

/**
 * Garmin Connect Personal API (developer.garmin.com/gc-developer-program/personal):
 * a person's own API key is exchanged for an access token (valid 24 hours), which reads
 * their own data. Pull only.
 */
const BASE = "https://personal.connectapi.garmin.com";

export class GarminError extends Error {
  constructor(
    message: string,
    /** 401/403: the key is wrong, expired or deleted. */
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Swaps the personal API key for an access token. */
export async function garminToken(apiKey: string): Promise<{ token: string; expiresAt: Date }> {
  const res = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
    method: "POST",
    // No "Accept: application/json": the token endpoint answers that with 406. Send what curl sends.
    headers: { Authorization: `ApiKey ${apiKey}`, Accept: "*/*" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new GarminError(`Garmin token ${res.status}`, res.status);
  const body = await res.text();
  const token = readToken(body);
  if (!token) throw new GarminError(`Garmin token response had no token (${res.headers.get("content-type")}, ${body.length} chars)`);
  // Documented as valid for 24 hours; renew a little early.
  return { token, expiresAt: new Date(Date.now() + 23 * 3_600_000) };
}

/** The token response isn't documented: take the usual OAuth2 field, or a bare token. */
export function readToken(body: string): string | null {
  try {
    const json = JSON.parse(body) as Record<string, unknown>;
    for (const k of ["access_token", "accessToken", "token"]) if (typeof json[k] === "string" && json[k]) return json[k];
    return null;
  } catch {
    const t = body.trim();
    return t && !/\s/.test(t) ? t : null;
  }
}

export type DaySteps = { date: string; steps: number; stepGoal: number | null };

/** Steps per day, start to end inclusive (Garmin allows up to 28 days). */
export async function garminSteps(token: string, start: string, end: string): Promise<DaySteps[]> {
  const res = await fetch(`${BASE}/usersummary-service/stats/steps/daily/${start}/${end}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "*/*" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new GarminError(`Garmin steps ${res.status}`, res.status);
  const rows = (await res.json()) as { calendarDate?: string; totalSteps?: number | null; stepGoal?: number | null }[];
  return rows
    .filter((r) => r.calendarDate && typeof r.totalSteps === "number")
    .map((r) => ({ date: r.calendarDate!, steps: r.totalSteps!, stepGoal: r.stepGoal ?? null }));
}
