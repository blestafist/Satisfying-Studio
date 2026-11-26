import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:4175';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: origin, channel: 'chromium' },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4175 --strictPort',
    url: origin,
    reuseExistingServer: false,
  },
});
