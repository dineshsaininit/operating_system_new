import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({ command, mode }) => {
  // BOSS v2 U05: never ship a demo fallback. A build with no API base URL would be the in-browser mock app
  // (synthetic data in localStorage), so it is refused unless VITE_ALLOW_MOCK_BUILD=true says it is a deliberate demo.
  const env = { ...loadEnv(mode, __dirname, ''), ...process.env };
  if (command === 'build' && !env.VITE_API_BASE_URL && env.VITE_ALLOW_MOCK_BUILD !== 'true') {
    throw new Error('VITE_API_BASE_URL is empty: refusing to build the in-browser mock app. Set VITE_API_BASE_URL=/api, or VITE_ALLOW_MOCK_BUILD=true for a demo build.');
  }
  return {
    plugins: [react()],
    resolve: {
      alias: { '@': path.resolve(__dirname, 'src') },
    },
    server: {
      port: 5173,
      open: true,
      // Same-origin /api calls go to the backend (server/). Set VITE_API_BASE_URL=/api in .env.local to use it.
      proxy: { '/api': { target: env.VITE_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true } },
    },
  };
});
