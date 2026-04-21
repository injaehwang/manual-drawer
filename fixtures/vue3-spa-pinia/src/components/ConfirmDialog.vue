<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  title: string
  message: string
  confirmLabel?: string
  variant?: 'default' | 'danger'
}>()

defineEmits<{
  (e: 'cancel'): void
  (e: 'confirm'): void
}>()

const { t } = useI18n()
</script>

<template>
  <div class="overlay" @click.self="$emit('cancel')">
    <div class="dialog" role="alertdialog" :aria-labelledby="'dialog-title'" :aria-describedby="'dialog-msg'">
      <h2 id="dialog-title">{{ title }}</h2>
      <p id="dialog-msg">{{ message }}</p>
      <div class="actions">
        <button type="button" @click="$emit('cancel')">{{ t('app.cancel') }}</button>
        <button
          type="button"
          :class="variant === 'danger' ? 'danger' : 'primary'"
          @click="$emit('confirm')"
        >
          {{ confirmLabel ?? t('app.confirm') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.dialog {
  background: white;
  padding: 1.5rem;
  border-radius: 8px;
  max-width: 440px;
  width: 90%;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}
.dialog h2 {
  margin: 0 0 0.5rem;
  font-size: 1.1rem;
}
.dialog p {
  margin: 0 0 1.5rem;
  color: #555;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
.actions button {
  padding: 0.5rem 1rem;
  border: 1px solid #ccc;
  background: white;
  border-radius: 4px;
}
.actions button.primary {
  background: #0066cc;
  color: white;
  border-color: #0066cc;
}
.actions button.danger {
  background: #c00;
  color: white;
  border-color: #c00;
}
</style>
