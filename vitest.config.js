import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    // Feste Zeitzone, damit Kalendertag und Zeitumstellung überall gleich geprüft werden.
    env: { TZ: 'Europe/Berlin' },
  },
})
