import { fileURLToPath, URL } from 'node:url';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { legacyPage, moduleJs, writeLegacy } from './scripts/legacy.mjs';

/**
 * Masa transisi (jembatan UI lama):
 *   /            -> UI lama (legacy/src) yang memanggil tracker-kdkmp-api lewat legacy/bridge.js
 *   /lama/mod/*  -> modul UI lama (xlsx, docs, panduan, snap)
 *   /baru/       -> aplikasi Vue; layar dipindah ke sini satu per satu
 */
function legacyBridge(): Plugin {
  return {
    name: 'kdkmp-legacy-bridge',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const u = (req.url ?? '').split('?')[0];
        const m = /^\/lama\/mod\/(\w+)\.js$/.exec(u);
        if (u === '/' || u === '/index.html') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(legacyPage());
        } else if (m && moduleJs(m[1]) !== null) {
          res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
          res.end(moduleJs(m[1]));
        } else next();
      });
    },
    closeBundle() {
      writeLegacy(path.resolve('dist'));
    },
  };
}

// Dev: /api dan /f diteruskan ke tracker-kdkmp-api lokal, sehingga browser melihat satu origin
// (sama dengan produksi di belakang load balancer) dan cookie SameSite=Strict berlaku.
export default defineConfig({
  base: '/baru/',
  plugins: [vue(), legacyBridge()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://localhost:8080', changeOrigin: false },
      '/f/': { target: process.env.API_URL ?? 'http://localhost:8080', changeOrigin: false },
    },
  },
  build: { outDir: 'dist/baru', emptyOutDir: true, sourcemap: true, target: 'es2022' },
  test: { environment: 'jsdom', include: ['test/**/*.test.ts'] },
});
