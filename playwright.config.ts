import { defineConfig, devices } from '@playwright/test';
const live = process.env.TEST_URL;
// Speed notes (CI used to take about 20 minutes):
// - Tests run with the Classic 3D look (tests/classic-look.json), because the drawn look's outline
//   pass doubles the cost of every frame on software WebGL. Tests about the look opt back in.
// - The phone project only runs touch and small-screen tests (@mobile, @smoke); everything else is
//   the same game logic and already runs on desktop.
// - Video is off; a trace is kept for a retried test, plus a screenshot on failure.
// - Service workers are blocked so every test loads the game fresh from the server; the offline
//   test opts back in (test.use({ serviceWorkers: 'allow' })).
// - CI splits the run across machines with --shard (see .github/workflows/playwright.yml).
export default defineConfig({
  testDir: './tests', timeout: 90000, expect: { timeout: 10000 }, fullyParallel: true,
  retries: process.env.CI ? 1 : 0, workers: process.env.CI ? 3 : undefined,
  reporter: process.env.CI ? [['list'], ['blob']] : [['list'], ['html', { open: 'never' }]],
  // The live check keeps the site's default look but, like every test, starts a new shop with
  // apples, bread and milk (new shops otherwise get three random products).
  use: { baseURL: live || 'http://127.0.0.1:8000',
    storageState: live ? { cookies: [], origins: [{ origin: new URL(live).origin, localStorage: [{ name: 'seaside-groceries-starter', value: 'apples,bread,milk' }] }] } : 'tests/classic-look.json',
    serviceWorkers: 'block', screenshot: 'only-on-failure', trace: 'on-first-retry', video: 'off',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', grep: /@mobile|@smoke/, use: { ...devices['Pixel 7'] } },
    // iPhone Safari's engine, for a few @smoke tests only (WebGL is software-rendered in CI).
    { name: 'webkit-smoke', grep: /@smoke/, use: { ...devices['iPhone 13'], launchOptions: { args: [] } } }],
  webServer: live ? undefined : { command: 'python3 -m http.server 8000 --bind 127.0.0.1 --directory public', url: 'http://127.0.0.1:8000', reuseExistingServer: !process.env.CI }
});
