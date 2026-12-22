import { defineConfig } from "@playwright/test";
const port = Number(process.env.GEOJEO_TEST_PORT || process.env.GEOINTEL_TEST_PORT || 3148);
const deployedURL=process.env.GEOJEO_TEST_URL || process.env.GEOINTEL_TEST_URL;
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 75000,
  workers: 1,
  use: {
    baseURL: deployedURL || "http://127.0.0.1:" + port,
    viewport: { width: 1440, height: 990 },
    launchOptions: {
      channel: process.env.GEOJEO_CHROME_CHANNEL || process.env.GEOINTEL_CHROME_CHANNEL || undefined,
      args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  webServer: deployedURL ? undefined : {
    command: "npm start -- --port " + port,
    url: "http://127.0.0.1:" + port,
    reuseExistingServer: !process.env.CI,
  },
});
