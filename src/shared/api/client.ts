import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';

/**
 * Client API bertipe penuh. Tipe `paths` dibangkitkan dari openapi.json milik
 * tracker-kdkmp-api (npm run api:types) — kontrak antar repo.
 *
 * - Sesi: cookie HttpOnly dari API (tidak pernah dibaca/disimpan JS).
 * - CSRF: header X-CSRF-Token = isi cookie CSRF, dipasang otomatis untuk POST/PUT/PATCH/DELETE.
 * - 401 dengan kode AUTH -> callback sessionExpired (padanan sessionExpired App:85).
 */
// Produksi (HTTPS): __Host-kdkmp_csrf. Lokal/tes (HTTP): kdkmp_csrf — sama dengan .env.example API.
export const CSRF_COOKIE =
  import.meta.env.VITE_CSRF_COOKIE ?? (import.meta.env.PROD ? '__Host-kdkmp_csrf' : 'kdkmp_csrf');
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown; requestId?: string };
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get isAuth() {
    return this.status === 401 || this.code === 'AUTH';
  }
}

export function readCookie(name: string, source = typeof document === 'undefined' ? '' : document.cookie): string {
  for (const part of source.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return '';
}

let onSessionExpired: (msg: string) => void = () => undefined;
export function setSessionExpiredHandler(fn: (msg: string) => void) {
  onSessionExpired = fn;
}

export const api = createClient<paths>({
  baseUrl: typeof window === 'undefined' ? '' : window.location.origin,
  credentials: 'same-origin',
  // fetch dibaca saat dipanggil (bukan saat modul dimuat) agar bisa diganti di tes
  fetch: (req: Request) => globalThis.fetch(req),
});

async function ensureCsrf(): Promise<string> {
  let t = readCookie(CSRF_COOKIE);
  if (!t) {
    await fetch(new URL('/api/v1/auth/csrf', window.location.origin), { credentials: 'same-origin' });
    t = readCookie(CSRF_COOKIE);
  }
  return t;
}

const csrfMiddleware: Middleware = {
  async onRequest({ request }) {
    if (UNSAFE.has(request.method)) request.headers.set('X-CSRF-Token', await ensureCsrf());
    return request;
  },
  async onResponse({ response, request }) {
    if (response.status === 401 && !request.url.includes('/api/v1/auth/')) {
      const body = (await response
        .clone()
        .json()
        .catch(() => null)) as ApiErrorBody | null;
      onSessionExpired(body?.error.message ?? 'AUTH');
    }
    return response;
  },
};
api.use(csrfMiddleware);

/** Ambil data dari hasil openapi-fetch atau lempar ApiError dengan pesan server (Bahasa Indonesia). */
export function unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || r.data === undefined) {
    const e = (r.error as ApiErrorBody | undefined)?.error;
    throw new ApiError(
      e?.message ?? `Server tidak merespons (${r.response.status})`,
      r.response.status,
      e?.code ?? 'HTTP',
      e?.requestId,
    );
  }
  return r.data;
}

/** Pesan untuk ditampilkan: kegagalan jaringan memakai teks aplikasi lama. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof TypeError) return 'Koneksi ke server terputus. Periksa internet lalu coba lagi.';
  return e instanceof Error ? e.message : String(e);
}
