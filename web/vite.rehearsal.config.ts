import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('./rehearsal/', import.meta.url)),
  base: '/spotlog/rehearsal/',
  build: {
    outDir: fileURLToPath(new URL('./dist/rehearsal/', import.meta.url)),
    emptyOutDir: true,
  },
});
