import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

function detectSystemChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const systemChrome = detectSystemChrome();

export default defineConfig({
  testDir: './tests/visual',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4321',
    headless: true,
    ...(systemChrome && !process.env.CI ? { launchOptions: { executablePath: systemChrome } } : {}),
  },
  webServer: {
    command: 'node tests/visual/static-preview.mjs',
    url: 'http://127.0.0.1:4321',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
