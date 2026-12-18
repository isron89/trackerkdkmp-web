<script setup lang="ts">
/**
 * Layar login — padanan #login (Index.html:214) dan App.html:58–199.
 */
import { onBeforeUnmount, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore } from '../store';
import { errorMessage } from '@/shared/api/client';
import { APP_TITLE } from '@/shared/labels';

type Step = 'email' | 'pin' | 'otp' | 'setpin';
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const step = ref<Step>('email');
const email = ref(auth.lastEmail());
const pin = ref('');
const code = ref('');
const pin1 = ref('');
const pin2 = ref('');
const otpTo = ref('');
const forgot = ref(false);
const busy = ref(false);
const status = ref(auth.notice);
const isError = ref(!!auth.notice);
const hlForgot = ref(false);
const wait = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

function say(msg: string, err = false) {
  status.value = msg;
  isError.value = err;
}

async function run(label: string, fn: () => Promise<void>) {
  busy.value = true;
  say(label);
  try {
    await fn();
  } catch (e) {
    const m = errorMessage(e);
    say(m, true);
    hlForgot.value = /PIN salah|terkunci/.test(m);
  } finally {
    busy.value = false;
  }
}

function startLogin() {
  const e = email.value.trim().toLowerCase();
  if (!e) return say('Isi email terdaftar.', true);
  email.value = e;
  void run('Memeriksa…', async () => {
    const r = await auth.start(e);
    if (r.hasPin) {
      step.value = 'pin';
      say('Masukkan PIN Anda.');
    } else await sendOtp(false);
  });
}

function doPin() {
  if (!/^\d{6}$/.test(pin.value)) return say('PIN terdiri dari 6 angka.', true);
  void run('Memeriksa PIN…', async () => {
    await auth.loginPin(email.value, pin.value);
    await afterLogin();
  });
}

function countdown(s: number) {
  wait.value = s;
  clearInterval(timer);
  timer = setInterval(() => {
    wait.value--;
    if (wait.value <= 0) clearInterval(timer);
  }, 1000);
}

async function sendOtp(isForgot: boolean) {
  forgot.value = isForgot;
  const r = await auth.requestOtp(email.value);
  otpTo.value = r.to;
  step.value = 'otp';
  code.value = '';
  say('Kode dikirim. Cek kotak masuk (atau folder spam).');
  countdown(60);
}

function forgotPin() {
  void run('Mengirim kode…', () => sendOtp(true));
}

function doOtp() {
  if (!/^\d{6}$/.test(code.value)) return say('Kode terdiri dari 6 angka.', true);
  void run('Memeriksa kode…', async () => {
    await auth.verifyOtp(email.value, code.value);
    await afterLogin();
  });
}

async function afterLogin() {
  if (auth.needPin || (forgot.value && auth.canResetPin)) {
    step.value = 'setpin';
    say('');
    return;
  }
  await go();
}

function savePin() {
  if (!/^\d{6}$/.test(pin1.value)) return say('PIN harus 6 angka.', true);
  if (pin1.value !== pin2.value) return say('Ulangi PIN belum sama.', true);
  void run('Menyimpan PIN…', async () => {
    await auth.setPin(pin1.value);
    await go('🔑 PIN tersimpan. Login berikutnya cukup email + PIN.');
  });
}

async function go(toast?: string) {
  const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : '/';
  await router.replace({ path: next, query: toast ? { info: toast } : {} });
}

function gantiEmail() {
  step.value = 'email';
  pin.value = '';
  code.value = '';
  hlForgot.value = false;
  say('');
}

onBeforeUnmount(() => clearInterval(timer));
const onlyDigits = (v: string) => v.replace(/\D/g, '').slice(0, 6);
</script>

<template>
  <main class="login">
    <section class="card" aria-labelledby="login-title">
      <div class="brand">KDKMP</div>
      <h1 id="login-title">{{ APP_TITLE }}</h1>
      <p class="muted">
        Masuk dengan email kantor yang terdaftar dan PIN 6 angka. Pertama kali (atau lupa PIN) kode OTP dikirim ke email
        Anda.
      </p>

      <form v-if="step === 'email'" @submit.prevent="startLogin">
        <label for="email">Email</label>
        <input id="email" v-model="email" type="email" autocomplete="username" placeholder="nama@pertamina.com" />
        <button type="submit" :disabled="busy">Lanjut</button>
      </form>

      <form v-else-if="step === 'pin'" @submit.prevent="doPin">
        <label for="pin">PIN 6 angka untuk {{ email }}</label>
        <input
          id="pin"
          :value="pin"
          type="password"
          inputmode="numeric"
          autocomplete="current-password"
          maxlength="6"
          @input="
            pin = onlyDigits(($event.target as HTMLInputElement).value);
            pin.length === 6 && doPin();
          "
        />
        <button type="submit" :disabled="busy">Masuk</button>
        <div class="links">
          <a href="#" @click.prevent="gantiEmail">← Ganti email</a>
          <a href="#" :class="{ hl: hlForgot }" @click.prevent="forgotPin">Lupa PIN? Masuk dengan OTP</a>
        </div>
      </form>

      <form v-else-if="step === 'otp'" @submit.prevent="doOtp">
        <label for="otp">Kode OTP dikirim ke {{ otpTo }}</label>
        <input
          id="otp"
          :value="code"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          @input="
            code = onlyDigits(($event.target as HTMLInputElement).value);
            code.length === 6 && doOtp();
          "
        />
        <button type="submit" :disabled="busy">Masuk</button>
        <div class="links">
          <a href="#" @click.prevent="gantiEmail">← Ganti email</a>
          <button type="button" class="link" :disabled="wait > 0 || busy" @click="forgotPin">
            {{ wait > 0 ? `Kirim ulang (${wait} dtk)` : 'Kirim ulang kode' }}
          </button>
        </div>
      </form>

      <form v-else @submit.prevent="savePin">
        <p>
          {{
            forgot
              ? 'Buat PIN baru untuk login berikutnya'
              : 'Buat PIN supaya login berikutnya cukup email + PIN, tanpa menunggu kode OTP'
          }}
        </p>
        <label for="pin1">PIN baru</label>
        <input id="pin1" v-model="pin1" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" />
        <label for="pin2">Ulangi PIN</label>
        <input id="pin2" v-model="pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" />
        <button type="submit" :disabled="busy">Simpan PIN &amp; masuk</button>
        <div class="links"><a href="#" @click.prevent="go()">Nanti saja</a></div>
      </form>

      <p v-if="status" class="status" :class="{ err: isError }" role="status">{{ status }}</p>
    </section>
  </main>
</template>

<style scoped>
.login {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--navy);
}
.card {
  width: 100%;
  max-width: 380px;
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 8px 24px #0003;
}
.brand {
  font-weight: 800;
  letter-spacing: 2px;
  color: var(--navy);
}
h1 {
  font-size: 1.15rem;
  margin: 4px 0 8px;
}
form {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}
input {
  padding: 10px;
  border: 1px solid #c8d1dc;
  border-radius: 8px;
  font-size: 1rem;
}
button[type='submit'] {
  padding: 10px;
  border: 0;
  border-radius: 8px;
  background: var(--navy);
  color: #fff;
  font-weight: 600;
}
button:disabled {
  opacity: 0.6;
}
.links {
  display: flex;
  justify-content: space-between;
  font-size: 0.85rem;
}
.link {
  background: none;
  border: 0;
  color: var(--link);
  padding: 0;
  font: inherit;
  cursor: pointer;
}
.hl {
  background: #fff3c4;
  border-radius: 4px;
  padding: 0 4px;
}
.status {
  margin-top: 12px;
  font-size: 0.9rem;
}
.err {
  color: #b42318;
}
</style>
