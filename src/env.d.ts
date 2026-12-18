/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** Opsional: timpa nama cookie CSRF dari API (default: __Host-kdkmp_csrf di build produksi, kdkmp_csrf di dev/tes) */
  readonly VITE_CSRF_COOKIE?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
