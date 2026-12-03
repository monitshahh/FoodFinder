import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // In development, /api requests are forwarded to the Express server, so no CORS setup is needed.
    proxy: { '/api': { target: 'http://127.0.0.1:5000', changeOrigin: true } },
  },
  build: { outDir: 'dist' },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'], // keeps Playwright specs in e2e/ out of Vitest
    setupFiles: './src/test/setup.js',
    globals: true,
  },
});
