import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const entry = fileURLToPath(new URL('./src/index.ts', import.meta.url));

export default defineConfig({
  build: {
    emptyOutDir: false,
    lib: {
      entry,
      name: 'ScopeManagerCore',
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
    },
  },
  test: {
    environment: 'node',
    globals: true,
    setupFiles: './test/setup.ts',
  },
});
