<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'

const { t } = useI18n()
const auth = useAuthStore()
const projects = useProjectsStore()
</script>

<template>
  <section class="home">
    <h1>{{ t('home.title') }}</h1>
    <p class="welcome">{{ t('home.welcome', { name: auth.user?.displayName ?? '' }) }}</p>
    <p class="summary">{{ t('home.summary', { count: projects.activeCount }) }}</p>

    <h2>{{ t('home.quickActions') }}</h2>
    <div class="actions">
      <RouterLink to="/projects" class="action-card">{{ t('nav.projects') }}</RouterLink>
      <RouterLink
        v-if="auth.role === 'admin' || auth.role === 'member'"
        to="/projects/new"
        class="action-card"
      >
        {{ t('projects.newButton') }}
      </RouterLink>
      <RouterLink v-if="auth.role === 'admin'" to="/users" class="action-card">
        {{ t('nav.users') }}
      </RouterLink>
      <RouterLink to="/settings" class="action-card">{{ t('nav.settings') }}</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.home h1 {
  margin: 0 0 0.5rem;
}
.welcome {
  font-size: 1.1rem;
  color: #555;
}
.summary {
  color: #777;
  margin-bottom: 2rem;
}
.actions {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 1rem;
}
.action-card {
  display: block;
  padding: 1.5rem;
  background: white;
  border-radius: 8px;
  text-decoration: none;
  color: #1d1d1f;
  font-weight: 500;
  transition: box-shadow 0.15s;
}
.action-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
}
</style>
