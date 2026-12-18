/**
 * Merakit halaman UI lama (legacy/src, salinan dari app lama, versi 2026-12-08.2)
 * satu index.html + modul statis, dengan jembatan legacy/bridge.js disisipkan paling awal.
 * Padanan doGet() + include() + getModule_() di Code.gs, tanpa mengubah isi berkas lama.
 *
 * Dipakai oleh plugin Vite (vite.config.ts): dev -> dilayani di "/", build -> dist/index.html + dist/lama/mod/*.js
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'legacy', 'src');
const TITLE = 'Tracker Pengecekan Lokasi KDKMP';
/** Code.gs MODULES_ */
export const MODULES = { xlsx: 'ModXlsx', docs: 'ModDocs', panduan: 'ModPanduan', snap: 'ModSnap' };

const read = (f) => readFileSync(path.join(SRC, f), 'utf8');

/** include('Styles'|'App') */
function include(name) {
  if (!['Styles', 'App'].includes(name)) throw new Error('Berkas tidak dikenal: ' + name);
  return read(name + '.html');
}

/** getModule_: isi modul tanpa tag <script> pembungkus */
export function moduleJs(name) {
  const f = MODULES[name];
  if (!f) return null;
  return read(f + '.html')
    .replace(/^\s*<script[^>]*>/i, '')
    .replace(/<\/script>\s*$/i, '');
}

/** halaman utama: Index.html dengan include() diganti + jembatan + judul/ikon */
export function legacyPage({ iconHref = '/baru/favicon.svg', modBase = '/lama/mod/' } = {}) {
  const bridge = readFileSync(path.join(ROOT, 'legacy', 'bridge.js'), 'utf8');
  let html = read('Index.html').replace(/<\?!=\s*include\('(\w+)'\);?\s*\?>/g, (_m, n) => include(n));
  if (/<\?/.test(html)) throw new Error('Templat Apps Script yang belum didukung tersisa di Index.html');
  const head =
    `<title>${TITLE}</title>` +
    `<meta name="theme-color" content="#0B2545">` +
    `<link rel="icon" href="${iconHref}" type="image/svg+xml">` +
    `<script>window.__KDKMP_MOD_BASE__=${JSON.stringify(modBase)};</script>` +
    `<script>\n${bridge}\n</script>`;
  html = html.replace(/<head[^>]*>/i, (m) => m + head);
  return html;
}

/** tulis hasil build ke folder dist */
export function writeLegacy(outDir) {
  writeFileSync(path.join(outDir, 'index.html'), legacyPage());
  const mod = path.join(outDir, 'lama', 'mod');
  mkdirSync(mod, { recursive: true });
  for (const n of Object.keys(MODULES)) writeFileSync(path.join(mod, n + '.js'), moduleJs(n));
}
