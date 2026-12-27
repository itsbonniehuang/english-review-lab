// Serves the parent folder so the site lives at /english-review-lab/, like a GitHub Pages project site.
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PW_PORT || 8790);
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/english-review-lab/`,
    channel: process.env.PW_CHANNEL || 'msedge',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/english-review-lab/index.html`,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'phone-375', use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: false } },
    { name: 'phone-390', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
