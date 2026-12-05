import { defineConfig, devices } from '@playwright/test';
const live = process.env.TEST_URL;
export default defineConfig({
  testDir: './tests', timeout: 90000, expect: { timeout: 10000 }, fullyParallel: true,
  retries: process.env.CI ? 1 : 0, workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: live || 'http://127.0.0.1:8000', screenshot: 'only-on-failure', trace: 'retain-on-failure', video: 'retain-on-failure',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }, { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    // iPhone Safari's engine, for a few @smoke tests only (WebGL is software-rendered in CI).
    { name: 'webkit-smoke', grep: /@smoke/, use: { ...devices['iPhone 13'], launchOptions: { args: [] } } }],
  webServer: live ? undefined : { command: 'python3 -m http.server 8000 --bind 127.0.0.1 --directory public', url: 'http://127.0.0.1:8000', reuseExistingServer: !process.env.CI }
});
