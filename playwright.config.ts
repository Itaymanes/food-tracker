import { defineConfig, devices } from "@playwright/test";

// Smoke test against `next dev` with the login mocked (DEV_AUTH_EMAIL, dev only) and
// no OpenAI key, so meals go through the simple splitter. Needs DATABASE_URL.
const PORT = 3100;
const EMAIL = "smoke@example.com";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: { ...devices["Pixel 7"], baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    port: PORT,
    timeout: 120_000,
    reuseExistingServer: false,
    env: { DEV_AUTH_EMAIL: EMAIL, ALLOWED_EMAILS: EMAIL, OPENAI_API_KEY: "" },
  },
});
