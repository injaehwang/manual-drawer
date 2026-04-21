<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUsersStore, type ManagedUser } from '@/stores/users'
import type { UserRole } from '@/stores/auth'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

const { t } = useI18n()
const users = useUsersStore()

const deleteTarget = ref<ManagedUser | null>(null)

function changeRole(user: ManagedUser) {
  const next: UserRole = user.role === 'admin' ? 'member' : 'admin'
  users.changeRole(user.id, next)
}

function confirmDelete() {
  if (deleteTarget.value) {
    users.deleteUser(deleteTarget.value.id)
    deleteTarget.value = null
  }
}
</script>

<template>
  <section class="users">
    <h1>{{ t('users.title') }}</h1>

    <table class="table">
      <thead>
        <tr>
          <th>{{ t('users.columnName') }}</th>
          <th>{{ t('users.columnEmail') }}</th>
          <th>{{ t('users.columnRole') }}</th>
          <th>{{ t('users.columnActions') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="u in users.items" :key="u.id">
          <td>{{ u.displayName }}</td>
          <td>{{ u.email }}</td>
          <td>
            <span class="role-badge" :data-role="u.role">
              {{ u.role === 'admin' ? t('users.roleAdmin') : t('users.roleMember') }}
            </span>
          </td>
          <td class="actions">
            <button type="button" @click="changeRole(u)">{{ t('users.changeRole') }}</button>
            <button type="button" class="danger" @click="deleteTarget = u">
              {{ t('users.deleteUser') }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>

    <ConfirmDialog
      v-if="deleteTarget"
      :title="t('users.deleteUser')"
      :message="deleteTarget.displayName"
      :confirm-label="t('app.delete')"
      variant="danger"
      @cancel="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.table {
  width: 100%;
  background: white;
  border-radius: 8px;
  border-collapse: collapse;
  overflow: hidden;
}
th,
td {
  padding: 0.75rem 1rem;
  text-align: left;
  border-bottom: 1px solid #eee;
}
th {
  background: #fafafa;
  font-weight: 600;
  font-size: 0.9rem;
  color: #555;
}
.role-badge {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  font-size: 0.8rem;
  background: #e8f0ff;
  color: #0066cc;
}
.role-badge[data-role='member'] {
  background: #f0f0f0;
  color: #555;
}
.actions {
  display: flex;
  gap: 0.25rem;
}
.actions button {
  padding: 0.3rem 0.6rem;
  border: 1px solid #ccc;
  background: white;
  border-radius: 4px;
  font-size: 0.85rem;
}
.actions button.danger {
  color: #c00;
  border-color: #f88;
}
</style>
