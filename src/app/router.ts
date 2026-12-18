import { createRouter, createWebHistory, type Router } from 'vue-router';
import { useAuthStore } from '@/features/auth/store';

export function createAppRouter(): Router {
  const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
      {
        path: '/masuk',
        name: 'masuk',
        component: () => import('@/features/auth/views/LoginView.vue'),
        meta: { public: true },
      },
      { path: '/', name: 'beranda', component: () => import('@/features/beranda/views/BerandaView.vue') },
      { path: '/:pathMatch(.*)*', redirect: '/' },
    ],
  });

  router.beforeEach(async (to) => {
    const auth = useAuthStore();
    await auth.init();
    if (!to.meta.public && !auth.loggedIn)
      return { name: 'masuk', query: to.fullPath !== '/' ? { next: to.fullPath } : {} };
    if (to.name === 'masuk' && auth.loggedIn) return { name: 'beranda' };
    return true;
  });
  return router;
}
