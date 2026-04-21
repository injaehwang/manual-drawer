<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { z } from 'zod'
import { useProjectsStore } from '@/stores/projects'

const { t } = useI18n()
const router = useRouter()
const projects = useProjectsStore()

const name = ref('')
const description = ref('')
const errors = ref<Record<string, string>>({})

const schema = z.object({
  name: z.string().min(1, 'nameRequired'),
  description: z.string()
})

function submit() {
  errors.value = {}
  const result = schema.safeParse({ name: name.value, description: description.value })
  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = String(issue.path[0])
      errors.value[key] = t(`errors.${issue.message}`)
    }
    return
  }
  const created = projects.createProject(result.data)
  router.push({ name: 'project-detail', params: { id: created.id } })
}
</script>

<template>
  <section class="new">
    <h1>{{ t('projects.new.title') }}</h1>

    <form @submit.prevent="submit" class="form">
      <label>
        <span>{{ t('projects.new.name') }}</span>
        <input v-model="name" type="text" required />
        <em v-if="errors.name" class="err">{{ errors.name }}</em>
      </label>
      <label>
        <span>{{ t('projects.new.description') }}</span>
        <textarea v-model="description" rows="4"></textarea>
      </label>
      <div class="actions">
        <button type="button" @click="router.back()">{{ t('app.cancel') }}</button>
        <button type="submit" class="primary">{{ t('projects.new.submit') }}</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.new {
  max-width: 600px;
  margin: 0 auto;
  padding: 2rem;
  background: white;
  border-radius: 8px;
}
.form {
  display: grid;
  gap: 1rem;
}
label {
  display: grid;
  gap: 0.25rem;
}
input,
textarea {
  padding: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font: inherit;
  font-family: inherit;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
button {
  padding: 0.5rem 1rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: white;
}
button.primary {
  background: #0066cc;
  color: white;
  border-color: #0066cc;
}
.err {
  color: #c00;
  font-size: 0.85rem;
  font-style: normal;
}
</style>
