<script setup>
defineProps({ loading: Boolean, error: String, empty: Boolean });
defineEmits(["retry"]);
</script>
<template>
  <div v-if="loading" class="state" role="status">
    <span class="sr-only">Загружаем…</span>
    <div class="skeleton" aria-hidden="true" />
    <div class="skeleton short" aria-hidden="true" />
  </div>
  <div v-else-if="error" class="state" role="alert">
    <p>{{ error }}</p>
    <button class="button" @click="$emit('retry')">Попробовать снова</button>
  </div>
  <div v-else-if="empty" class="state"><p>Здесь пока ничего нет</p></div>
  <slot v-else />
</template>
