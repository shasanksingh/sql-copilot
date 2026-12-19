import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const runtime = path.join(root, ".runtime", "account-isolation", process.env.ISOLATION_RUN_ID ?? String(Date.now()));
const apiBase = "http://127.0.0.1:5100";
const frontendBase = "http://127.0.0.1:4100";

export default defineConfig({
  testDir: path.join(root, "frontend", "e2e"),
  projects: [
    { name: "account-isolation", testMatch: "auth-isolation.spec.ts" },
    ...(process.env.CAPTURE_CAROUSEL === "1" ? [{ name: "local-carousel", testDir: path.join(root, "local-only", "linkedin", "tools"), testMatch: "capture-current.spec.cjs" }] : [])
  ],
  outputDir: path.join(runtime, "browser-results"),
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: "line",
  use: { ...devices["Desktop Chrome"], baseURL: frontendBase, viewport: { width: 1600, height: 1000 }, trace: "retain-on-failure" },
  webServer: [
    {
      command: '"../.venv/Scripts/python.exe" ../tests/run_isolation_api.py',
      url: `${apiBase}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        SQL_COPILOT_DISABLE_RUNTIME_SECRETS: "1",
        LLM_PROVIDER: "local",
        SQL_COPILOT_LLM_PROVIDER: "local",
        SQL_COPILOT_REMOTE_LLM: "0",
        SQL_COPILOT_RUNTIME_DIR: runtime,
        SQL_COPILOT_SQLITE_DIR: path.join(runtime, "sqlite"),
        SQL_COPILOT_CACHE_DIR: path.join(runtime, "cache"),
        SQL_COPILOT_LOG_DIR: path.join(runtime, "logs"),
        SQL_COPILOT_MODEL_DIR: path.join(runtime, "models"),
        AUTH_DB_PATH: path.join(runtime, "sqlite", "auth.db"),
        SCHEMA_REQUEST_DB_PATH: path.join(runtime, "sqlite", "auth.db"),
        AGENT_FEEDBACK_DB_PATH: path.join(runtime, "sqlite", "feedback.db"),
        PRIVATE_AGENT_FEEDBACK_DB_PATH: path.join(runtime, "sqlite", "private-feedback.db"),
        PRIVATE_SCHEMA_ALLOW_REMOTE_LLM: "0",
        AUTH_COOKIE_SECURE: "0",
        FRONTEND_ORIGIN: frontendBase,
        FRONTEND_ORIGINS: frontendBase,
      }
    },
    {
      command: "npx next dev --hostname 127.0.0.1 --port 4100",
      url: `${frontendBase}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { NEXT_PUBLIC_API_BASE_URL: apiBase }
    }
  ]
});
