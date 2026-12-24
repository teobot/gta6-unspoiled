import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/page",
  fullyParallel: true,
  use: { channel: "chrome", baseURL: "http://localhost:4173" },
  webServer: { command: "npm start", port: 4173 },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true } },
  ],
});
