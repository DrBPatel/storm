import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4179', viewport: { width: 375, height: 667 }, hasTouch: true },
  webServer: { command: 'npm run build && npx vite preview --port 4179 --strictPort', url: 'http://localhost:4179', reuseExistingServer: true },
});
