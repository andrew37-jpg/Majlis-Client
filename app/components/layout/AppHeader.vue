<script setup lang="ts">
import { useRouter } from "#imports";
import { telegram } from "~/integrations/telegram/index.ts";
defineProps<{ showBack?: boolean }>();
const emit = defineEmits<{ back: [] }>();
const router = useRouter();
function close() {
  const sdk = telegram();
  if (sdk?.close) sdk.close();
  else router.push("/");
}
</script>
<template>
  <header class="client-chrome" aria-label="MAJLIS мини-приложение">
    <button v-if="showBack" @click="emit('back')">Назад</button>
    <button v-else @click="close">Закрыть</button>
    <div><strong>MAJLIS</strong><small>мини-приложение</small></div>
  </header>
</template>
<style scoped>
.client-chrome {
  font-family: "Inter", var(--font);
  display: grid;
  grid-template-columns: 1fr 1.4fr 1fr;
  align-items: center;
  padding: 52px 14px 16px;
  gap: 8px;
}
button {
  padding: 0;
  text-align: left;
  font-size: 16px;
}
strong {
  display: block;
  font:
    600 16px/1.1 "Inter",
    var(--font);
}
div {
  text-align: center;
}
small {
  display: block;
  font-size: 12px;
  color: #a0aada;
  margin-top: 3px;
}
</style>
