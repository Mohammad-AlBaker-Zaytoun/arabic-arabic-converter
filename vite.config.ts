import { defineConfig } from 'vite';

const local = { host: '127.0.0.1', port: 4394, strictPort: true };

export default defineConfig({
  // Fonts stay separate files: the security policy allows only files from this site.
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: local,
  preview: local,
});
