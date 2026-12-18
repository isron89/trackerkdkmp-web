/// <reference types="node" />
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { legacyPage, moduleJs } from '../../scripts/legacy.mjs';

const BRIDGE = readFileSync(path.resolve('legacy/bridge.js'), 'utf8');

describe('halaman UI lama', () => {
  it('include() diganti, jembatan dipasang sebelum skrip aplikasi', () => {
    const html = legacyPage();
    expect(html).not.toMatch(/<\?/);
    const iBridge = html.indexOf('Jembatan UI lama');
    const iApp = html.indexOf('TRACKER KDKMP — client');
    expect(iBridge).toBeGreaterThan(0);
    expect(iApp).toBeGreaterThan(iBridge);
  });
  it('modul tanpa tag <script>, nama asing ditolak', () => {
    const js = moduleJs('xlsx')!;
    expect(js).toContain('XLSX_MIN');
    expect(js).not.toMatch(/<\/?script/i);
    expect(moduleJs('lain')).toBeNull();
  });
});

type Run = Record<string, (...a: unknown[]) => void> & {
  withSuccessHandler(f: (r: unknown) => void): Run;
  withFailureHandler(f: (e: Error) => void): Run;
};
const g = () => (window as unknown as { google: { script: { run: Run } } }).google.script.run;
function call(fn: string, ...args: unknown[]) {
  return new Promise<unknown>((res, rej) => g().withSuccessHandler(res).withFailureHandler(rej)[fn]!(...args));
}
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('jembatan google.script.run → API', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'kdkmp_csrf=tok123';
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    // skrip klasik, sama seperti di halaman
    new Function(BRIDGE)();
  });

  it('api(token, method, args) → POST /api/v1/rpc/:method dengan CSRF', async () => {
    fetchMock.mockReturnValueOnce(json(200, { result: { ok: 1 } }));
    await expect(call('api', 'cookie', 'getDetail', ['KDK00001'])).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/rpc/getDetail');
    expect(init.method).toBe('POST');
    expect(init.headers['X-CSRF-Token']).toBe('tok123');
    expect(JSON.parse(init.body)).toEqual({ args: ['KDK00001'] });
  });

  it('getIndex dikembalikan sebagai teks JSON seperti versi lama', async () => {
    fetchMock.mockReturnValueOnce(json(200, { result: { base: [], ver: 'v' } }));
    const r = await call('api', 'cookie', 'getIndex', ['']);
    expect(typeof r).toBe('string');
    expect(JSON.parse(r as string)).toEqual({ base: [], ver: 'v' });
  });

  it('setPin → PUT /me/pin', async () => {
    fetchMock.mockReturnValueOnce(json(200, { ok: true }));
    await call('api', 'cookie', 'setPin', ['123456', '654321']);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/me/pin');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ pin: '123456', oldPin: '654321' });
  });

  it('login PIN → token penanda "cookie" (bukan token sesi)', async () => {
    fetchMock.mockReturnValueOnce(
      json(200, { user: { email: 'a@b' }, needPin: false, canResetPin: false, expiresAt: 1 }),
    );
    const r = (await call('verifyPin', 'a@b', '123456')) as { token: string };
    expect(r.token).toBe('cookie');
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/auth/pin');
  });

  it('401 diberi awalan AUTH agar UI lama menampilkan login', async () => {
    fetchMock.mockReturnValueOnce(json(401, { error: { code: 'AUTH', message: 'Sesi habis' } }));
    await expect(call('api', 'cookie', 'getDetail', ['x'])).rejects.toThrow(/^AUTH: Sesi habis/);
  });

  it('getModule dari berkas statis, nama asing ditolak', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response('var X=1;', { status: 200 })));
    await expect(call('api', 'cookie', 'getModule', ['xlsx'])).resolves.toBe('var X=1;');
    expect(fetchMock.mock.calls[0]![0]).toBe('/lama/mod/xlsx.js');
    await expect(call('api', 'cookie', 'getModule', ['../x'])).rejects.toThrow('Modul tidak dikenal');
  });

  it('token lama di localStorage ditukar ke cookie sebelum panggilan lain', async () => {
    const legacy = 'a'.repeat(64);
    localStorage.setItem('kdkmp_token', legacy);
    fetchMock.mockReturnValueOnce(json(200, { user: {}, session: {} })).mockReturnValueOnce(json(200, { result: 1 }));
    new Function(BRIDGE)();
    await call('api', 'x', 'getBootstrap', []);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/auth/session/adopt');
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ token: legacy });
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/v1/rpc/getBootstrap');
    expect(localStorage.getItem('kdkmp_token')).toBe('cookie');
  });
});
