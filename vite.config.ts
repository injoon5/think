import { fileRoutes } from 'filesystem-routing/vite';
import { defineConfig } from 'vitest/config';
import solid from '@solidjs/vite-plugin';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  // Client mode: no index.html and no mount file. The plugin generates the entries
  // around src/App.tsx (wrapped in src/Document.tsx), and `vite build` prerenders
  // the shell into a static dist/client that Cloudflare serves as an SPA.
  plugins: [
    solid({ start: true, extensions: ['.jsx', '.tsx'], diagnostics: true }),
    fileRoutes({ types: true }),
    tailwind(),
  ],
  server: { port: 3000, host: true },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./vitest-setup.ts'],
    isolate: false,
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
});
