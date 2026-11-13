<script setup lang="ts">
import UiInlineError from "~/components/ui/UiInlineError.vue";
import { errorInfo } from "~/utils/errors";
import { ref, onMounted, onScopeDispose, useId } from "vue";
import { useRuntimeConfig } from "#imports";
import { cdekWidgetOptions } from "~/services/delivery.ts";
import { loadYandexMaps } from "~/services/yandex-maps.ts";
const config = useRuntimeConfig().public;
const props = defineProps<{ disabled?: boolean; city?: string }>();
const emit = defineEmits<{ "choose": [code: string] }>();
const rootId = `cdek-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
const loading = ref(false),
  error = ref("");
let instance: {destroy(): void} | null | undefined,
  timer: ReturnType<typeof setTimeout> | undefined,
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
      props.city,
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
    // @cdek-it/widget 4.1.0 declares the schema output as constructor input.
    // Its constructor calls widgetSchema.validateSync(input), which supplies defaults.
    instance = new Widget(options as ConstructorParameters<typeof Widget>[0]);
  } catch (e) {
    if (disposed || current !== generation) return;
    destroy();
    loading.value = false;
    error.value =
      e instanceof Error ? errorInfo(e).message : "Карта СДЭК временно недоступна.";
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
    <UiInlineError v-if="error" class="error" role="alert">{{ error }}</UiInlineError>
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
