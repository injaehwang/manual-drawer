import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type UserRole = 'admin' | 'member'

export interface AuthUser {
  id: string
  email: string
  displayName: string
  role: UserRole
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)

  const isAuthenticated = computed(() => user.value !== null)
  const role = computed(() => user.value?.role ?? null)

  function login(asRole: UserRole) {
    user.value = {
      id: asRole === 'admin' ? 'u-admin' : 'u-member',
      email: asRole === 'admin' ? 'admin@example.com' : 'member@example.com',
      displayName: asRole === 'admin' ? '관리자' : '홍길동',
      role: asRole
    }
  }

  function logout() {
    user.value = null
  }

  function updateProfile(displayName: string) {
    if (user.value) {
      user.value = { ...user.value, displayName }
    }
  }

  return { user, isAuthenticated, role, login, logout, updateProfile }
})
