import { defineConfig } from "@playwright/test";

// specs/17 §3: recorded mode only (live env unset), 1280×800 and 768×1024.
export default defineConfig({
  testDir: "e2e",
  webServer: { command: "npm run build && npm run start", url: "http://localhost:3000", timeout: 240_000, reuseExistingServer: true },
  use: { baseURL: "http://localhost:3000" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } },
  ],
});
