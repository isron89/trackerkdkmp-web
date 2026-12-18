import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createAppRouter } from '@/app/router';
import App from '@/App.vue';
import { LEGACY_TOKEN_KEY } from '@/features/auth/store';

/** Server palsu: rute -> respons. Mencatat permintaan untuk diperiksa. */
type Handler = (body: unknown, req: Request) => [number, unknown];
function fakeServer(routes: Record<string, Handler>) {
  const calls: { method: string; path: string; body: unknown; csrf: string | null }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const path = new URL(req.url).pathname;
    const text = req.method === 'GET' ? '' : await req.text();
    const body = text ? (JSON.parse(text) as unknown) : undefined;
    calls.push({ method: req.method, path, body, csrf: req.headers.get('x-csrf-token') });
    if (path === '/api/v1/auth/csrf') document.cookie = 'kdkmp_csrf=tok123';
    const h = routes[`${req.method} ${path}`];
    const [status, json] = h ? h(body, req) : [404, { error: { code: 'NOT_FOUND', message: 'x' } }];
    return new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

const user = { email: 'sbm@contoh.co.id', nama: 'Budi', jabatan: 'SBM', role: 'SBM', cakupan: 'SBM A', kelola: false };
const AUTH401: Handler = () => [401, { error: { code: 'AUTH', message: 'AUTH: belum masuk' } }];

async function boot() {
  setActivePinia(createPinia());
  const router = createAppRouter();
  await router.push('/');
  const w = mount(App, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

beforeEach(() => {
  document.cookie = 'kdkmp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('alur login', () => {
  it('email tanpa PIN → OTP → buat PIN → beranda', async () => {
    const calls = fakeServer({
      'GET /api/v1/auth/csrf': () => [200, { csrfToken: 'tok123' }],
      'GET /api/v1/me': AUTH401,
      'POST /api/v1/auth/start': () => [200, { hasPin: false }],
      'POST /api/v1/auth/otp': () => [200, { ok: true, to: 'sb•••@contoh.co.id' }],
      'POST /api/v1/auth/otp/verify': () => [200, { user, needPin: true, canResetPin: true, expiresAt: 0 }],
      'PUT /api/v1/me/pin': () => [200, { ok: true }],
    });
    const { w, router } = await boot();
    expect(router.currentRoute.value.name).toBe('masuk');

    await w.get('#email').setValue('SBM@contoh.co.id');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.text()).toContain('Kode OTP dikirim ke sb•••@contoh.co.id');
    expect(localStorage.getItem('kdkmp_last_email')).toBe('sbm@contoh.co.id');

    await w.get('#otp').setValue('123456');
    await flushPromises();
    expect(w.text()).toContain('Buat PIN supaya login berikutnya cukup email + PIN');

    await w.get('#pin1').setValue('385194');
    await w.get('#pin2').setValue('385195');
    await w.get('form').trigger('submit');
    expect(w.text()).toContain('Ulangi PIN belum sama.');

    await w.get('#pin2').setValue('385194');
    await w.get('form').trigger('submit');
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('beranda'));
    await vi.waitFor(() => expect(w.text()).toContain('PIN tersimpan'));

    // setiap POST/PUT membawa token CSRF
    expect(calls.filter((c) => c.method !== 'GET').every((c) => c.csrf === 'tok123')).toBe(true);
    // token tidak pernah disimpan di localStorage
    expect(localStorage.getItem(LEGACY_TOKEN_KEY)).toBeNull();
  });

  it('PIN salah menampilkan pesan server dan menyorot "Lupa PIN"', async () => {
    fakeServer({
      'GET /api/v1/auth/csrf': () => [200, { csrfToken: 'tok123' }],
      'GET /api/v1/me': AUTH401,
      'POST /api/v1/auth/start': () => [200, { hasPin: true }],
      'POST /api/v1/auth/pin': () => [
        400,
        { error: { code: 'BAD_REQUEST', message: 'PIN salah. Sisa 4 percobaan. Bila lupa…' } },
      ],
    });
    const { w } = await boot();
    await w.get('#email').setValue('sbm@contoh.co.id');
    await w.get('form').trigger('submit');
    await flushPromises();
    await w.get('#pin').setValue('000001');
    await flushPromises();
    expect(w.text()).toContain('PIN salah. Sisa 4 percobaan.');
    expect(w.find('a.hl').exists()).toBe(true);
  });

  it('token lama di localStorage dipindah ke cookie lalu dihapus', async () => {
    localStorage.setItem(LEGACY_TOKEN_KEY, 'a'.repeat(64));
    const calls = fakeServer({
      'GET /api/v1/auth/csrf': () => [200, { csrfToken: 'tok123' }],
      'POST /api/v1/auth/session/adopt': () => [200, { user, session: { metode: 'pin', kedaluwarsa: 0, dibuat: 0 } }],
      'GET /api/v1/me': () => [200, { user, session: { metode: 'pin', kedaluwarsa: 0, dibuat: 0 } }],
    });
    const { router } = await boot();
    expect(calls.some((c) => c.path === '/api/v1/auth/session/adopt')).toBe(true);
    expect(localStorage.getItem(LEGACY_TOKEN_KEY)).toBeNull();
    expect(router.currentRoute.value.name).toBe('beranda');
  });
});
