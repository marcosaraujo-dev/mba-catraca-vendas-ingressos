import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Os testes de integração compartilham um único banco: um arquivo por vez.
    fileParallelism: false,
  },
});
