<script setup lang="ts">
import { computed } from "vue";
import Icon from "./Icon.vue";
const props = defineProps({ loading: Boolean, error: String, empty: Boolean });
defineEmits<{ "retry": [] }>();
const offline = computed(() => props.error?.startsWith("Нет связи") === true);
</script>
<template>
  <div v-if="loading" class="state" role="status">
    <span class="sr-only">Загружаем…</span>
    <div class="skeleton" aria-hidden="true" />
    <div class="skeleton short" aria-hidden="true" />
  </div>
  <section
    v-else-if="error"
    class="state"
    :class="{ 'offline-state': offline }"
    role="alert"
  >
    <template v-if="offline"
      ><span class="offline-symbol"><Icon name="link" /></span>
      <h1>Нет связи</h1></template
    >
    <p>{{ error }}</p>
    <button class="button primary" @click="$emit('retry')">
      {{ offline ? "Повторить" : "Попробовать снова" }}
    </button>
  </section>
  <div v-else-if="empty" class="state"><p>Здесь пока ничего нет</p></div>
  <slot v-else />
</template>
<style scoped>
.offline-state {
  text-align: left;
  padding: 28px 0;
  background: none;
  border: 0;
}
.offline-state h1 {
  font: 500 clamp(36px, 12vw, 48px) / 0.95 var(--heading);
  letter-spacing: -0.05em;
  margin: 24px 0 12px;
}
.offline-state p {
  color: #b7bdde;
  line-height: 1.5;
}
.offline-symbol {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: #ffffff14;
}
.offline-state .button {
  margin-top: 18px;
}
</style>
