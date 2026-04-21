<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

defineProps<{ id: string }>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const projects = useProjectsStore()

const project = computed(() => projects.byId(String(route.params.id)))

const activeTab = computed({
  get: () => (route.query.tab as string) || 'overview',
  set: (v: string) => router.replace({ query: { ...route.query, tab: v } })
})

const showDeleteConfirm = ref(false)

const canDelete = computed(() => auth.role === 'admin')

function confirmDelete() {
  if (!project.value) return
  projects.deleteProject(project.value.id)
  router.replace({ name: 'projects' })
}

const tabs = [
  { id: 'overview', labelKey: 'projects.detail.tabOverview' },
  { id: 'members', labelKey: 'projects.detail.tabMembers' },
  { id: 'activity', labelKey: 'projects.detail.tabActivity' }
]
</script>

<template>
  <section v-if="project" class="detail">
    <header class="header">
      <div>
        <h1>{{ project.name }}</h1>
        <p class="status">{{ t(`projects.status.${project.status}`) }}</p>
      </div>
      <div class="header-actions">
        <button v-if="canDelete" class="danger" @click="showDeleteConfirm = true">
          {{ t('app.delete') }}
        </button>
      </div>
    </header>

    <nav class="tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        role="tab"
        :aria-selected="activeTab === tab.id"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ t(tab.labelKey) }}
      </button>
    </nav>

    <div class="tab-panel">
      <div v-if="activeTab === 'overview'">
        <p>{{ project.description }}</p>
      </div>
      <div v-else-if="activeTab === 'members'">
        <p>{{ t('projects.detail.memberCount', { count: project.memberIds.length }) }}</p>
        <ul>
          <li v-for="mid in project.memberIds" :key="mid">{{ mid }}</li>
        </ul>
      </div>
      <div v-else-if="activeTab === 'activity'">
        <p>최근 활동이 없습니다.</p>
      </div>
    </div>

    <ConfirmDialog
      v-if="showDeleteConfirm"
      :title="t('projects.detail.deleteConfirmTitle')"
      :message="t('projects.detail.deleteConfirmMessage', { name: project.name })"
      :confirm-label="t('app.delete')"
      variant="danger"
      @cancel="showDeleteConfirm = false"
      @confirm="confirmDelete"
    />
  </section>
  <section v-else>
    <p>{{ t('app.loading') }}</p>
  </section>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1rem;
}
.status {
  color: #666;
  margin: 0.25rem 0 0;
  font-size: 0.9rem;
}
.tabs {
  display: flex;
  gap: 0.25rem;
  border-bottom: 1px solid #ddd;
  margin-bottom: 1rem;
}
.tabs button {
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
}
.tabs button.active {
  border-bottom-color: #0066cc;
  color: #0066cc;
}
.danger {
  background: #c00;
  color: white;
  border: none;
  padding: 0.4rem 0.8rem;
  border-radius: 4px;
}
.tab-panel {
  padding: 1rem;
  background: white;
  border-radius: 8px;
}
</style>
