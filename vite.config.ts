import { defineConfig } from 'vitest/config'
export default defineConfig({
  base: './',
  build: { outDir: 'out/ui' },
  test: { testTimeout: 60000, include: ['tests/unit/**/*.test.ts'] },
})
