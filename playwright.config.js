import { defineConfig } from '@playwright/test';
const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4173/';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  workers: 1,
  use: { baseURL, locale: 'zh-CN', launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  webServer: process.env.TEST_URL
    ? undefined
    : { command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort', url: baseURL },
});
