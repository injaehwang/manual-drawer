<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const router = useRouter()

function logout() {
  auth.logout()
  router.push('/login')
}
</script>

<template>
  <nav class="navbar" aria-label="메인">
    <div class="container">
      <RouterLink to="/" class="brand">{{ t('app.title') }}</RouterLink>
      <ul class="links">
        <li><RouterLink to="/">{{ t('nav.home') }}</RouterLink></li>
        <li><RouterLink to="/projects">{{ t('nav.projects') }}</RouterLink></li>
        <li v-if="auth.role === 'admin'"><RouterLink to="/users">{{ t('nav.users') }}</RouterLink></li>
        <li><RouterLink to="/settings">{{ t('nav.settings') }}</RouterLink></li>
      </ul>
      <div class="user">
        <span>{{ auth.user?.displayName }}</span>
        <button @click="logout">{{ t('app.logout') }}</button>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.navbar {
  background: white;
  border-bottom: 1px solid #eee;
  padding: 0.75rem 0;
}
.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 1.5rem;
  display: flex;
  align-items: center;
  gap: 2rem;
}
.brand {
  font-weight: 700;
  text-decoration: none;
  color: #1d1d1f;
}
.links {
  display: flex;
  gap: 1rem;
  list-style: none;
  padding: 0;
  margin: 0;
}
.links a {
  color: #555;
  text-decoration: none;
}
.links a.router-link-active {
  color: #0066cc;
  font-weight: 600;
}
.user {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.user button {
  padding: 0.3rem 0.7rem;
  background: white;
  border: 1px solid #ccc;
  border-radius: 4px;
}
</style>
