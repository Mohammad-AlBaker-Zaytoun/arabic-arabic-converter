import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/core/*.conformance.ts'], testTimeout: 60_000 },
});
