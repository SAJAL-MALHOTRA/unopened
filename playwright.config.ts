import { defineConfig, devices } from "@playwright/test";

const remoteUrl = process.env.TEST_BASE_URL;
const channel = process.env.PLAYWRIGHT_BROWSER_CHANNEL;
const localPort = process.env.TEST_PORT || "3173";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  reporter: "list",
  use: {
    baseURL: remoteUrl || `http://127.0.0.1:${localPort}`,
    launchOptions: {args:["--enable-unsafe-swiftshader"]},
    ...(channel ? { channel } : {}),
  },
  projects: [
    {
      name: "phone-390x844",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
    {
      name: "desktop-1440x900",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    },
  ],
  webServer: remoteUrl ? undefined : {
    command: `node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port ${localPort}`,
    url: `http://127.0.0.1:${localPort}`,
  },
});
