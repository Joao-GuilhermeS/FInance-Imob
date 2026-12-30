import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/ui',
  testMatch: '*.pw.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 120_000,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:5199',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 5199 --strictPort',
    url: 'http://127.0.0.1:5199',
    reuseExistingServer: !process.env.CI,
    env: { VITE_SUPABASE_URL: 'https://mock.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'chave-ficticia' },
  },
})
