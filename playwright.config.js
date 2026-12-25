const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 390, height: 667 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node scripts/test-server.mjs 4173',
    url: 'http://127.0.0.1:4173/index.html',
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
    {
      name: 'webkit',
      testMatch: /(boot|offline|new-drugs|highs|howto|jobs|favors|career|backup|safer-saves|rumors|install-app)\.spec\.js/,
      use: { browserName: 'webkit' },
    },
  ],
});
