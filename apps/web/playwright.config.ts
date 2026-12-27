import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './a11y',
  testMatch: '**/*.a11y.ts',
  outputDir: './node_modules/.cache/playwright',
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', locale: 'pt-BR' },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
});
