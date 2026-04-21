import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/pages/HomePage.vue'),
    meta: { requiresAuth: true, title: 'home.title' }
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/LoginPage.vue'),
    meta: { anonymous: true, title: 'login.title' }
  },
  {
    path: '/projects',
    name: 'projects',
    component: () => import('@/pages/ProjectsPage.vue'),
    meta: { requiresAuth: true, title: 'projects.title' }
  },
  {
    path: '/projects/new',
    name: 'project-new',
    component: () => import('@/pages/ProjectNewPage.vue'),
    meta: { requiresAuth: true, roles: ['admin', 'member'], title: 'projects.new.title' }
  },
  {
    path: '/projects/:id',
    name: 'project-detail',
    component: () => import('@/pages/ProjectDetailPage.vue'),
    props: true,
    meta: { requiresAuth: true, title: 'projects.detail.title' }
  },
  {
    path: '/users',
    name: 'users',
    component: () => import('@/pages/UsersPage.vue'),
    meta: { requiresAuth: true, roles: ['admin'], title: 'users.title' }
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/pages/SettingsPage.vue'),
    meta: { requiresAuth: true, title: 'settings.title' }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/pages/NotFoundPage.vue'),
    meta: { anonymous: true, title: 'notFound.title' }
  }
]

export const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to) => {
  const auth = useAuthStore()

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  const required = to.meta.roles as string[] | undefined
  if (required && auth.role && !required.includes(auth.role)) {
    return { name: 'home' }
  }

  return true
})
