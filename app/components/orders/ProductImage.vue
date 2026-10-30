<script setup lang="ts">
import type { PropType } from "vue";
import { errorInfo } from "~/utils/errors";
import { ref, watch, onMounted, onScopeDispose } from "vue";
import { useService } from "~/composables/useService.ts";
import Icon from "~/components/ui/Icon.vue";
const props = defineProps({ imageUrl: String as PropType<string | null>, name: String as PropType<string | null> });
const { service } = useService();
const element = ref<HTMLElement | null>(null);
const nearby = ref(false);
let observer: IntersectionObserver | undefined;
onMounted(() => {
  if (typeof IntersectionObserver === "undefined" || !element.value) {
    nearby.value = true;
    return;
  }
  // Defer the authenticated fetch itself, not just decoding an already-fetched blob.
  observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    nearby.value = true;
    observer?.disconnect();
  }, { rootMargin: "200px" });
  observer.observe(element.value);
});
const source = ref(""),
  error = ref(""),
  loading = ref(false);
let controller: AbortController | undefined,
  blobUrl: string | null | undefined,
  version = 0;
function revoke() {
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = null;
}
watch(
  [() => props.imageUrl, nearby],
  async ([value, visible]) => {
    const current = ++version;
    controller?.abort();
    revoke();
    source.value = "";
    error.value = "";
    loading.value = false;
    if (!value || !visible) return;
    controller = new AbortController();
    loading.value = true;
    try {
      const blob = await service.imageContent(value, controller.signal);
      if (current !== version) return;
      blobUrl = URL.createObjectURL(blob);
      source.value = blobUrl;
    } catch (e) {
      if (current === version && errorInfo(e).name !== "AbortError")
        error.value = "Изображение недоступно";
    } finally {
      if (current === version) loading.value = false;
    }
  },
  { immediate: true },
);
onScopeDispose(() => {
  ++version;
  observer?.disconnect();
  controller?.abort();
  revoke();
});
</script>
<template>
  <span ref="element" class="product-image" :aria-busy="loading"
    ><img
      v-if="source"
      :src="source"
      :alt="name || 'Товар'"
      @error="
        source = '';
        error = 'Изображение недоступно';
      "
    /><span
      v-else
      role="img"
      :aria-label="
        error ||
        (imageUrl ? 'Загрузка изображения' : 'Изображение не предоставлено')
      "
      ><Icon name="box" /><small v-if="error">{{ error }}</small></span
    ></span
  >
</template>
<style scoped>
.product-image {
  display: grid;
  place-items: center;
  min-width: 0;
  width: 100%;
  height: 100%;
  color: #747583;
}
img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
small {
  font-size: 10px;
}
</style>
