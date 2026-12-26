import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `npm run dev` saves to the real Catalyst project. `npm run dev:offline` uses the in-memory API instead.
const OFFLINE = `http://127.0.0.1:${process.env.API_PORT ?? 3901}`;
const CATALYST = 'https://doc-editor-app-60026008601.development.catalystserverless.in';
const offline = process.env.OFFLINE === '1';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: offline ? OFFLINE : CATALYST,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, offline ? '' : '/server/ajaia_api'),
      },
    },
  },
});
