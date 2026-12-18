import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api, ApiError, unwrap } from '@/shared/api/client';
import type { LoginResponse, PubUser } from '@/shared/api/types';

/** Kunci localStorage aplikasi lama. Token hanya dibaca sekali untuk dipindah ke cookie, lalu dihapus. */
export const LEGACY_TOKEN_KEY = 'kdkmp_token';
export const LAST_EMAIL_KEY = 'kdkmp_last_email';
export const MSG_SESI_BERAKHIR = 'Sesi berakhir atau akun dinonaktifkan. Silakan masuk lagi.';

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* mode privat */
    }
  },
  del: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* mode privat */
    }
  },
};

export const useAuthStore = defineStore('auth', () => {
  const user = ref<PubUser | null>(null);
  const ready = ref(false);
  /** Pesan untuk layar login (mis. sesi berakhir) */
  const notice = ref('');
  /** setelah login: perlu buat PIN / boleh reset PIN (afterLogin App:129) */
  const needPin = ref(false);
  const canResetPin = ref(false);

  const loggedIn = computed(() => !!user.value);
  const lastEmail = () => ls.get(LAST_EMAIL_KEY) ?? '';

  function applyLogin(r: LoginResponse) {
    user.value = r.user;
    needPin.value = r.needPin;
    canResetPin.value = r.canResetPin;
    notice.value = '';
  }

  /** Boot: pindahkan sesi lama (bila ada) lalu ambil pengguna dari cookie. */
  async function init() {
    if (ready.value) return;
    try {
      const legacy = ls.get(LEGACY_TOKEN_KEY);
      if (legacy && /^[0-9a-f]{64}$/i.test(legacy)) {
        ls.del(LEGACY_TOKEN_KEY);
        await api.POST('/api/v1/auth/session/adopt', { body: { token: legacy } });
      } else if (legacy) ls.del(LEGACY_TOKEN_KEY);
      const r = await api.GET('/api/v1/me');
      user.value = r.response.ok && r.data ? r.data.user : null;
    } catch {
      user.value = null;
    } finally {
      ready.value = true;
    }
  }

  async function start(email: string) {
    const e = email.trim().toLowerCase();
    const r = unwrap(await api.POST('/api/v1/auth/start', { body: { email: e } }));
    ls.set(LAST_EMAIL_KEY, e);
    return r;
  }

  async function loginPin(email: string, pin: string) {
    applyLogin(unwrap(await api.POST('/api/v1/auth/pin', { body: { email, pin } })));
  }

  async function requestOtp(email: string) {
    const r = unwrap(await api.POST('/api/v1/auth/otp', { body: { email } }));
    ls.set(LAST_EMAIL_KEY, email);
    return r;
  }

  async function verifyOtp(email: string, code: string) {
    applyLogin(unwrap(await api.POST('/api/v1/auth/otp/verify', { body: { email, code } })));
  }

  async function setPin(pin: string, oldPin?: string) {
    unwrap(await api.PUT('/api/v1/me/pin', { body: oldPin ? { pin, oldPin } : { pin } }));
    needPin.value = false;
  }

  async function logout() {
    await api.POST('/api/v1/auth/logout').catch(() => undefined);
    user.value = null;
  }

  /** Dipanggil client API saat 401 (sessionExpired App:85). */
  function expire(_serverMsg?: string) {
    user.value = null;
    notice.value = MSG_SESI_BERAKHIR;
  }

  const isAuthError = (e: unknown) => e instanceof ApiError && e.isAuth;

  return {
    user,
    ready,
    notice,
    needPin,
    canResetPin,
    loggedIn,
    lastEmail,
    init,
    start,
    loginPin,
    requestOtp,
    verifyOtp,
    setPin,
    logout,
    expire,
    isAuthError,
  };
});
