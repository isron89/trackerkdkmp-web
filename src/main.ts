import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { createAppRouter } from './app/router';
import { setSessionExpiredHandler } from './shared/api/client';
import { useAuthStore } from './features/auth/store';
import './styles/main.css';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
const router = createAppRouter();
app.use(router);

// 401 dari API mana pun → kembali ke login dengan pesan yang sama seperti aplikasi lama
setSessionExpiredHandler(() => {
  useAuthStore(pinia).expire();
  void router.replace({ name: 'masuk' });
});

app.mount('#app');
