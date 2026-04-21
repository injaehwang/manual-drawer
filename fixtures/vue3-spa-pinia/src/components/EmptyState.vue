<script setup lang="ts">
defineProps<{ message: string }>()
</script>

<template>
  <div class="empty" role="status">
    <p>{{ message }}</p>
    <slot />
  </div>
</template>

<style scoped>
.empty {
  text-align: center;
  padding: 3rem 2rem;
  color: #888;
  background: white;
  border-radius: 8px;
}
</style>
