<script setup>
import { ref, onMounted, onScopeDispose, useId } from "vue";
import { useRuntimeConfig } from "#imports";
import { cdekWidgetOptions } from "~/services/delivery.js";
import { loadYandexMaps } from "~/services/yandex-maps.js";
const config = useRuntimeConfig().public;
const props = defineProps({ disabled: Boolean });
const emit = defineEmits(["choose"]);
const rootId = `cdek-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
const loading = ref(false),
  error = ref("");
let instance,
  timer,
  generation = 0,
  disposed = false;
function destroy() {
  clearTimeout(timer);
  instance?.destroy();
  instance = null;
}
async function start() {
  const current = ++generation;
  destroy();
  error.value = "";
  loading.value = true;
  try {
    const options = cdekWidgetOptions(
      config,
      rootId,
      (code) => {
        if (!disposed && current === generation && !props.disabled)
          emit("choose", code);
      },
      () => {
        if (disposed || current !== generation) return;
        clearTimeout(timer);
        loading.value = false;
      },
    );
    const [{ default: Widget }] = await Promise.all([
      import("@cdek-it/widget"),
      loadYandexMaps(options.apiKey),
    ]);
    if (disposed || current !== generation) return;
    timer = setTimeout(() => {
      if (disposed || current !== generation) return;
      ++generation;
      destroy();
      loading.value = false;
      error.value =
        "Не удалось загрузить карту СДЭК. Проверьте подключение и повторите попытку.";
    }, 35000);
    instance = new Widget(options);
  } catch (e) {
    if (disposed || current !== generation) return;
    destroy();
    loading.value = false;
    error.value =
      e instanceof Error ? e.message : "Карта СДЭК временно недоступна.";
  }
}
onMounted(start);
onScopeDispose(() => {
  disposed = true;
  ++generation;
  destroy();
});
</script>
<template>
  <div class="cdek-widget" :class="{ blocked: disabled }" :aria-busy="loading">
    <p v-if="loading" role="status">Загружаем карту СДЭК…</p>
    <div v-show="!error" :id="rootId" class="cdek-map" :inert="disabled" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button
      v-if="error"
      type="button"
      class="button"
      :disabled="disabled"
      @click="start"
    >
      Повторить загрузку карты
    </button>
  </div>
</template>
<style scoped>
.cdek-widget {
  min-width: 0;
  overflow: hidden;
  border-radius: 16px;
}
.cdek-map {
  width: 100%;
  height: min(560px, 65dvh);
  min-height: 340px;
  color: #171717;
  background: white;
}
.blocked .cdek-map {
  pointer-events: none;
  opacity: 0.6;
}
</style>
