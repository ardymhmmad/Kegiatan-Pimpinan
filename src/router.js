import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/admin' },
    { path: '/login', component: () => import('@/views/LoginView.vue') },
    { path: '/admin', component: () => import('@/views/AdminView.vue'), meta: { auth: true } },
    { path: '/display/:slug', component: () => import('@/views/DisplayView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/admin' },
  ],
})
router.beforeEach((to) => {
  const a = useAuth()
  if (to.meta.auth && !a.session) return '/login'
  if (to.path === '/login' && a.session) return '/admin'
})
export default router
