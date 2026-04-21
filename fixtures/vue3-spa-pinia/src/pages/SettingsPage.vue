<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t, locale } = useI18n()
const auth = useAuthStore()

const displayName = ref(auth.user?.displayName ?? '')
const saved = ref(false)

function save() {
  auth.updateProfile(displayName.value)
  saved.value = true
  setTimeout(() => (saved.value = false), 2000)
}
</script>

<template>
  <section class="settings">
    <h1>{{ t('settings.title') }}</h1>

    <div class="card">
      <h2>{{ t('settings.profile') }}</h2>
      <form @submit.prevent="save" class="form">
        <label>
          <span>{{ t('settings.displayName') }}</span>
          <input v-model="displayName" type="text" />
        </label>
        <label>
          <span>{{ t('settings.email') }}</span>
          <input :value="auth.user?.email" type="email" disabled />
        </label>
        <div class="actions">
          <button type="submit" class="primary">{{ t('app.save') }}</button>
          <span v-if="saved" class="saved">✓ {{ t('settings.saveSuccess') }}</span>
        </div>
      </form>
    </div>

    <div class="card">
      <h2>{{ t('settings.language') }}</h2>
      <select v-model="locale">
        <option value="ko">{{ t('settings.languageKorean') }}</option>
        <option value="en">{{ t('settings.languageEnglish') }}</option>
      </select>
    </div>
  </section>
</template>

<style scoped>
.card {
  background: white;
  padding: 1.5rem;
  border-radius: 8px;
  margin-bottom: 1rem;
}
.card h2 {
  margin: 0 0 1rem;
  font-size: 1.1rem;
}
.form {
  display: grid;
  gap: 1rem;
  max-width: 400px;
}
label {
  display: grid;
  gap: 0.25rem;
}
input,
select {
  padding: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font: inherit;
}
input:disabled {
  background: #f5f5f5;
  color: #888;
}
.actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}
button.primary {
  padding: 0.5rem 1rem;
  background: #0066cc;
  color: white;
  border: none;
  border-radius: 4px;
}
.saved {
  color: #090;
  font-size: 0.9rem;
}
</style>
