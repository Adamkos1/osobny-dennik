// Automatizované GUI testy (Playwright). Spustenie: npm run test:gui
// Výsledok: HTML report v priečinku playwright-report/ a snímky obrazovky v e2e-screenshots/
const { defineConfig, devices } = require('@playwright/test');

const PORT = 3999;
module.exports = defineConfig({
  testDir: './e2e',
  timeout: 30000,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }], ['json', { outputFile: 'playwright-report/results.json' }]],
  use: {
    baseURL: process.env.BASE_URL || `http://localhost:${PORT}`,
    locale: 'sk-SK',
    screenshot: 'on',
    trace: 'retain-on-failure',
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  // ak nie je zadaná BASE_URL (napr. adresa na hostingu), spustí sa server s čistou testovacou databázou
  webServer: process.env.BASE_URL ? undefined : {
    command: 'node -e "require(\'fs\').rmSync(\'data/e2e\',{recursive:true,force:true})" && node --disable-warning=ExperimentalWarning server.js',
    url: `http://localhost:${PORT}`,
    env: { PORT: String(PORT), DB_FILE: 'data/e2e/dennik.db' },
    reuseExistingServer: false,
  },
});
