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

export type GarminDay = { steps: number | null; stepGoal: number | null; totalKcal: number | null; activeKcal: number | null };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/** The day's summary: steps and calories burned so far (null when Garmin has nothing for that day). */
export async function garminDay(token: string, date: string): Promise<GarminDay | null> {
  const res = await fetch(`${BASE}/usersummary-service/usersummary/daily?calendarDate=${date}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "*/*" },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new GarminError(`Garmin summary ${res.status}`, res.status);
  return readDay(await res.json());
}

export function readDay(json: unknown): GarminDay | null {
  if (!json || typeof json !== "object") return null;
  const d = json as Record<string, unknown>;
  const day = {
    steps: num(d.totalSteps),
    stepGoal: num(d.dailyStepGoal),
    totalKcal: num(d.totalKilocalories),
    activeKcal: num(d.activeKilocalories),
  };
  return day.steps === null && day.totalKcal === null ? null : day;
}

/** Steps alone, from Garmin's daily steps statistics (a second source when the summary has none). */
export async function garminDaySteps(token: string, date: string): Promise<{ steps: number | null; stepGoal: number | null }> {
  const res = await fetch(`${BASE}/usersummary-service/stats/steps/daily/${date}/${date}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "*/*" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new GarminError(`Garmin steps ${res.status}`, res.status);
  const rows = (await res.json()) as { calendarDate?: string; totalSteps?: number | null; stepGoal?: number | null }[];
  const row = Array.isArray(rows) ? rows.find((r) => r.calendarDate === date) ?? rows[0] : undefined;
  return { steps: num(row?.totalSteps), stepGoal: num(row?.stepGoal) };
}
