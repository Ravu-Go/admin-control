import { defineConfig } from '@playwright/test';
const port = Number(process.env.RAVU_TEST_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('RAVU_TEST_PORT must be a valid TCP port.');
const localOrigin = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: './tests', testIgnore: ['**/private/**'], fullyParallel: true, workers: 2, forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { channel: 'chromium', baseURL: process.env.STAGING_URL || localOrigin, viewport: { width: 1440, height: 1000 }, locale: 'en-TZ', timezoneId: 'Africa/Dar_es_Salaam', trace: 'retain-on-failure' },
  ...(process.env.STAGING_URL ? {} : { webServer: { command: `npm run dev -- --port ${port} --strictPort`, url: localOrigin, reuseExistingServer: false } }),
});
