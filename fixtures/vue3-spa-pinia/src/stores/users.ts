import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { UserRole } from './auth'

export interface ManagedUser {
  id: string
  displayName: string
  email: string
  role: UserRole
}

const SEED: ManagedUser[] = [
  { id: 'u-admin', displayName: '관리자', email: 'admin@example.com', role: 'admin' },
  { id: 'u-member', displayName: '홍길동', email: 'member@example.com', role: 'member' },
  { id: 'u-kim', displayName: '김영희', email: 'kim@example.com', role: 'member' },
  { id: 'u-park', displayName: '박철수', email: 'park@example.com', role: 'member' }
]

export const useUsersStore = defineStore('users', () => {
  const items = ref<ManagedUser[]>(structuredClone(SEED))

  function changeRole(id: string, role: UserRole) {
    const u = items.value.find((u) => u.id === id)
    if (u) u.role = role
  }

  function deleteUser(id: string) {
    items.value = items.value.filter((u) => u.id !== id)
  }

  return { items, changeRole, deleteUser }
})
