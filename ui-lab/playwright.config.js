import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./qa",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4173/cashflow/",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command:
      "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --base /cashflow/",
    url: "http://127.0.0.1:4173/cashflow/",
  },
});
