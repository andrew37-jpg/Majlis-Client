<script setup lang="ts">
import { errorInfo } from "~/utils/errors";
import { computed, ref } from "vue";
import { useRuntimeConfig } from "#imports";
import { safeUrl, openExternal } from "~/integrations/telegram/index.ts";
const config = useRuntimeConfig();
const error = ref("");
const url = computed(() => {
  const value = safeUrl(config.public.supportUrl);
  return value?.protocol === "https:" ? value.href : null;
});
function contact() {
  try {
    openExternal(url.value || "");
  } catch (e) {
    error.value = errorInfo(e).message;
  }
}
</script>
<template>
  <div class="support-contact">
    <button v-if="url" class="button primary" @click="contact">
      Связаться с поддержкой
    </button>
    <p v-else class="muted">
      Для первого заказа откройте персональную ссылку, полученную от менеджера.
      Общий контакт поддержки пока не указан.
    </p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </div>
</template>
