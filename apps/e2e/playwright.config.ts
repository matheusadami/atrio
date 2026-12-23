import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4399', permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: { command: 'tsx fakeServer.ts', url: 'http://127.0.0.1:4399', reuseExistingServer: false },
});
