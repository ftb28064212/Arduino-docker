import { defineConfig } from 'vite';

// During development the API server runs separately (see README):
//   cd server && npm start    -> http://localhost:8080
//   cd web && npm run dev     -> http://localhost:5173 (proxies /api)
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
});
