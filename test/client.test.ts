import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage, readCookie, unwrap } from '@/shared/api/client';

describe('client API', () => {
  it('readCookie', () => {
    expect(readCookie('kdkmp_csrf', 'a=1; kdkmp_csrf=abc%3D; b=2')).toBe('abc=');
    expect(readCookie('x', 'a=1')).toBe('');
  });

  it('unwrap melempar pesan server apa adanya', () => {
    const r = {
      error: { error: { code: 'BAD_REQUEST', message: 'Format email tidak valid.' } },
      response: new Response(null, { status: 400 }),
    };
    expect(() => unwrap(r)).toThrowError('Format email tidak valid.');
    try {
      unwrap(r);
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(400);
    }
  });

  it('pesan jaringan sama dengan aplikasi lama', () => {
    expect(errorMessage(new TypeError('fetch failed'))).toBe(
      'Koneksi ke server terputus. Periksa internet lalu coba lagi.',
    );
  });
});
