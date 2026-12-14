import { defineConfig, devices } from "@playwright/test";

// Runs against a running stack (default: Docker Compose via Nginx on :8080).
//   docker compose up -d --build && npm run test:e2e
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false, // tests share one library
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      grepInvert: /@mobile/,
    },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
});
