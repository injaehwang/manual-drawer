<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { z } from 'zod'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const error = ref<string | null>(null)

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
})

function submit() {
  const result = schema.safeParse({ email: email.value, password: password.value })
  if (!result.success) {
    error.value = t('login.errorInvalid')
    return
  }
  // Demo behavior: any valid-looking creds succeed as member
  auth.login('member')
  const redirect = (route.query.redirect as string) ?? '/'
  router.replace(redirect)
}

function demoLogin(role: 'admin' | 'member') {
  auth.login(role)
  const redirect = (route.query.redirect as string) ?? '/'
  router.replace(redirect)
}
</script>

<template>
  <section class="login">
    <h1>{{ t('login.title') }}</h1>

    <form @submit.prevent="submit" class="form">
      <label>
        <span>{{ t('login.email') }}</span>
        <input v-model="email" type="email" required />
      </label>
      <label>
        <span>{{ t('login.password') }}</span>
        <input v-model="password" type="password" required />
      </label>
      <button type="submit" class="primary">{{ t('login.submit') }}</button>
      <p v-if="error" class="error">{{ error }}</p>
    </form>

    <hr />

    <div class="demo">
      <button type="button" @click="demoLogin('admin')">{{ t('login.asAdmin') }}</button>
      <button type="button" @click="demoLogin('member')">{{ t('login.asMember') }}</button>
    </div>
  </section>
</template>

<style scoped>
.login {
  max-width: 400px;
  margin: 3rem auto;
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
input {
  padding: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font: inherit;
}
button {
  padding: 0.6rem 1rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: white;
}
button.primary {
  background: #0066cc;
  color: white;
  border-color: #0066cc;
}
.demo {
  display: grid;
  gap: 0.5rem;
  margin-top: 1rem;
}
.error {
  color: #c00;
  font-size: 0.9rem;
}
hr {
  margin: 1.5rem 0;
  border: none;
  border-top: 1px solid #eee;
}
</style>
