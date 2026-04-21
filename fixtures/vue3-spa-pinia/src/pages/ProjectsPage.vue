<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore, type ProjectStatus } from '@/stores/projects'
import ProjectCard from '@/components/ProjectCard.vue'
import EmptyState from '@/components/EmptyState.vue'

const { t } = useI18n()
const auth = useAuthStore()
const projects = useProjectsStore()

const filters: Array<{ value: ProjectStatus | 'all'; labelKey: string }> = [
  { value: 'all', labelKey: 'projects.filterAll' },
  { value: 'active', labelKey: 'projects.filterActive' },
  { value: 'archived', labelKey: 'projects.filterArchived' }
]

const canCreate = auth.role === 'admin' || auth.role === 'member'
</script>

<template>
  <section class="projects">
    <header class="header">
      <h1>{{ t('projects.title') }}</h1>
      <RouterLink v-if="canCreate" to="/projects/new" class="new-btn">
        {{ t('projects.newButton') }}
      </RouterLink>
    </header>

    <div class="controls">
      <input
        v-model="projects.searchQuery"
        type="search"
        :placeholder="t('projects.searchPlaceholder')"
        class="search"
      />
      <div class="filter-group" role="radiogroup">
        <button
          v-for="f in filters"
          :key="f.value"
          type="button"
          role="radio"
          :aria-checked="projects.statusFilter === f.value"
          :class="{ active: projects.statusFilter === f.value }"
          @click="projects.statusFilter = f.value"
        >
          {{ t(f.labelKey) }}
        </button>
      </div>
    </div>

    <div v-if="projects.filtered.length === 0">
      <EmptyState :message="t('projects.empty')" />
    </div>
    <div v-else class="grid">
      <ProjectCard v-for="p in projects.filtered" :key="p.id" :project="p" />
    </div>
  </section>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}
.new-btn {
  padding: 0.5rem 1rem;
  background: #0066cc;
  color: white;
  text-decoration: none;
  border-radius: 4px;
}
.controls {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.5rem;
  align-items: center;
}
.search {
  flex: 1;
  padding: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
}
.filter-group {
  display: flex;
  gap: 0.25rem;
}
.filter-group button {
  padding: 0.4rem 0.8rem;
  border: 1px solid #ccc;
  background: white;
  border-radius: 4px;
}
.filter-group button.active {
  background: #0066cc;
  color: white;
  border-color: #0066cc;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}
</style>
