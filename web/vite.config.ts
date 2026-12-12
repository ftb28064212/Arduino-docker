import { defineConfig, type Plugin } from 'vite';

// A unique id for every build. It is compiled into the app and also written to
// dist/version.json, so an open page can notice when the server has a newer build.
const BUILD_ID = `${new Date().toISOString()}-${Math.random().toString(36).slice(2, 8)}`;

const versionFile = (): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) + '\n' });
  },
});

// During development the API server runs separately (see README):
//   cd server && npm start    -> http://localhost:8080
//   cd web && npm run dev     -> http://localhost:5173 (proxies /api)
export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [versionFile()],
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
