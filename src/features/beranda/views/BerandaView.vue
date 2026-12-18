<script setup lang="ts">
/**
 * Halaman awal sementara. Dashboard, peta, daftar lokasi, transaksi, dst. diport per
 * layar mengikuti 05_MATRIKS_LAYAR.md ke folder src/features/<fitur>.
 */
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/features/auth/store';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

async function keluar() {
  await auth.logout();
  await router.replace('/masuk');
}
</script>

<template>
  <main class="beranda">
    <header>
      <strong>Tracker KDKMP</strong>
      <span v-if="auth.user"
        >{{ auth.user.nama }} • {{ auth.user.role }} • {{ auth.user.cakupanLabel ?? auth.user.cakupan }}</span
      >
      <button type="button" @click="keluar">Keluar</button>
    </header>
    <p v-if="route.query.info" class="toast" role="status">{{ route.query.info }}</p>
    <p>Login berhasil. Layar berikutnya diport sesuai matriks layar.</p>
  </main>
</template>

<style scoped>
.beranda {
  padding: 16px;
}
header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}
.toast {
  background: #e6f4ea;
  padding: 8px 12px;
  border-radius: 8px;
}
</style>
