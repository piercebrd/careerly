import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 90000,
  use: {
    actionTimeout: 12000,
    baseURL: "http://127.0.0.1:3218",
    channel: process.env.CHROME_CHANNEL || undefined,
    acceptDownloads: true,
  },
  webServer: {
    command: "npm run dev -- --port 3218",
    url: "http://127.0.0.1:3218",
    timeout: 120000,
    env: {
      E2E: String(Date.now()),
      SUPABASE_URL: "",
      OPENAI_API_KEY: "",
      ANTHROPIC_API_KEY: "",
      TAVILY_API_KEY: "",
    },
  },
});
