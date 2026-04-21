<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { Project } from '@/stores/projects'

defineProps<{ project: Project }>()

const { t } = useI18n()
</script>

<template>
  <RouterLink :to="{ name: 'project-detail', params: { id: project.id } }" class="card">
    <header>
      <h3>{{ project.name }}</h3>
      <span class="status" :data-status="project.status">
        {{ t(`projects.status.${project.status}`) }}
      </span>
    </header>
    <p class="desc">{{ project.description }}</p>
    <footer>
      <small>{{ project.memberIds.length }}명</small>
      <small>{{ project.createdAt }}</small>
    </footer>
  </RouterLink>
</template>

<style scoped>
.card {
  display: block;
  padding: 1rem;
  background: white;
  border-radius: 8px;
  text-decoration: none;
  color: inherit;
  transition: box-shadow 0.15s;
}
.card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
}
header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 0.5rem;
}
h3 {
  margin: 0;
  font-size: 1rem;
}
.status {
  font-size: 0.75rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: #e8f0ff;
  color: #0066cc;
}
.status[data-status='archived'] {
  background: #f0f0f0;
  color: #666;
}
.status[data-status='planning'] {
  background: #fef3c7;
  color: #a16207;
}
.desc {
  color: #666;
  font-size: 0.9rem;
  margin: 0 0 1rem;
}
footer {
  display: flex;
  justify-content: space-between;
  color: #999;
}
</style>
