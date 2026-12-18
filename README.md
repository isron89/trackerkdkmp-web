# tracker-kdkmp-web

Frontend Tracker KDKMP: **Vue 3.5 + TypeScript + Vite + Pinia + Vue Router**, disajikan nginx di Cloud Run.
Pasangan repo: [`tracker-kdkmp-api`](../tracker-kdkmp-api). Keduanya di **satu domain** (load balancer):
`/` → web, `/api/*`, `/jobs/*`, `/f/*` → api. Karena satu origin, tidak ada CORS dan cookie sesi `SameSite=Strict` berlaku.

## Masa transisi: jembatan UI

Agar operasional bisa langsung pindah ke sistem baru tanpa mengubah alur:

| Alamat           | Isi                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/`              | UI lama (`legacy/src/*.html`, salinan dari `source/services_tracker-kdkmp_…/src`, versi 2026-12-08.2) |
| `/lama/mod/*.js` | modul UI lama (xlsx, docs, panduan, snap), padanan `getModule`                                                   |
| `/baru/`         | aplikasi Vue; layar dipindah ke sini satu per satu                                                               |

`legacy/bridge.js` menggantikan `google.script.run`: `api(token, method, args)` -> `POST /api/v1/rpc/:method`,
login -> `/api/v1/auth/*`, `setPin` -> `PUT /api/v1/me/pin`. Sesi tetap cookie HttpOnly; `localStorage.kdkmp_token`
hanya berisi penanda `cookie`, dan token lama ditukar sekali lewat `/auth/session/adopt`.
`scripts/legacy.mjs` merakit halaman (padanan `doGet` + `include`), dipakai Vite saat dev dan build.

Aturan: **jangan ubah `legacy/src`** selain menyalin rilis baru dari aplikasi lama. Perbaikan dilakukan di API
(paritas diuji) atau dengan memindahkan layar ke Vue. UI lama memakai CSP yang lebih longgar (`$csp_lama` di
nginx: skrip inline, Google Fonts, Leaflet dari unpkg), sama dengan aplikasi lama. Hapus `legacy/`, `$csp_lama`
dan plugin `kdkmp-legacy-bridge` setelah semua layar pindah, lalu kembalikan Vue ke `/`.

Uji yang sudah dijalankan: login PIN, login OTP + buat PIN (Agen, Manager),
semua menu, detail lokasi, isi form pengecekan + unggah foto, unduh Excel, laporan PPT, lewat nginx dengan CSP
produksi. Tes unit jembatan: `test/legacy/bridge.test.ts`.

## Status

| Bagian                                                                                | Status                                                                          |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Kerangka: router + guard login, Pinia, client API bertipe, penanganan sesi berakhir   | ✅                                                                              |
| Login email -> PIN / OTP -> buat PIN (teks & alur sama dengan `05_MATRIKS_LAYAR.md §2`) | ✅ + tes                                                                        |
| Pemindahan sesi lama (`localStorage.kdkmp_token` -> cookie HttpOnly) saat cutover      | ✅                                                                              |
| 17 layar lain (dashboard, peta, lokasi, form, transaksi, bulk, …)                     | 🔁 berjalan lewat jembatan UI lama; ⬜ port per layar ke `src/features/<fitur>` |

## Mulai cepat

```bash
nvm use                         # Node 24.24.0
npm ci
# jalankan tracker-kdkmp-api di :8080, lalu:
npm run dev                     # http://localhost:5173/ = UI lama, /baru/ = Vue (proxy /api, /f -> :8080)
# data demo di API: lihat tracker-kdkmp-api `npm run demo:data`
```

## Kontrak dengan API

Tipe semua endpoint dibangkitkan dari `openapi.json` milik API:

```bash
npm run api:types               # default ../tracker-kdkmp-api/openapi.json; atau API_SPEC=<path/url>
npm run api:check               # CI: gagal bila tipe belum diperbarui
```

Pemakaian (bertipe penuh, URL & body dicek compiler):

```ts
import { api, unwrap } from '@/shared/api/client';
const r = unwrap(await api.POST('/api/v1/auth/start', { body: { email } }));
```

Client otomatis: mengirim cookie, memasang `X-CSRF-Token`, dan mengarahkan ke login dengan pesan
"Sesi berakhir atau akun dinonaktifkan. Silakan masuk lagi." bila API membalas 401.

## Struktur

```
src/
  main.ts, App.vue
  app/router.ts              rute + guard login
  shared/api/                client.ts (openapi-fetch + CSRF + error), schema.d.ts (DIBANGKITKAN), types.ts
  shared/labels.ts           label tampilan dari App.html (bukan aturan bisnis)
  features/<fitur>/          views/, components/, store.ts — satu folder per layar/fitur
  styles/
nginx/templates/             konfigurasi nginx (CSP ketat, cache aset, SPA fallback)
test/                        Vitest + Vue Test Utils (jsdom)
infra/github/ci.yml          workflow GitHub Actions (salin ke .github/workflows/ci.yml saat repo dibuat)
```

## Aturan penting

- **Aturan bisnis di API**, Web menampilkan hasil dan melakukan validasi ringan untuk UX.
- **Tanpa `v-html`** (ESLint error) dan tanpa skrip/CSS dari CDN: CSP `script-src 'self'`. Leaflet di-bundle via npm saat layar peta diport.
- Jangan simpan token atau data pribadi di `localStorage`. Sesi ada di cookie HttpOnly yang tidak bisa dibaca JS.
- Teks yang dilihat pengguna disalin dari aplikasi lama.

## Deploy

`cloudbuild.yaml`: build image nginx -> deploy Cloud Run `kdkmp-web`. Penyiapan load balancer satu domain ada di
`tracker-kdkmp-api/infra/setup-gcp.sh`. Env runtime: `FRAME_ALLOW` (domain yang boleh membingkai aplikasi, mis. `https://ptm.id`).
