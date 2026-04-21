<script setup lang="ts">
import { RouterView } from 'vue-router'
import NavBar from './components/NavBar.vue'
import { useAuthStore } from './stores/auth'

const auth = useAuthStore()
</script>

<template>
  <div class="app">
    <NavBar v-if="auth.isAuthenticated" />
    <main class="main">
      <RouterView />
    </main>
  </div>
</template>

<style>
body {
  margin: 0;
  font-family: system-ui, -apple-system, sans-serif;
  background: #f5f5f7;
  color: #1d1d1f;
}
.app {
  min-height: 100vh;
}
.main {
  max-width: 1200px;
  margin: 0 auto;
  padding: 1.5rem;
}
button {
  cursor: pointer;
  font: inherit;
}
a {
  color: #0066cc;
}
</style>
