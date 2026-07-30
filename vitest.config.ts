import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The logic layer is deliberately framework-free, so it needs no DOM.
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globals: false,
  },
});
