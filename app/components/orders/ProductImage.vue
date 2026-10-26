<script setup>
import { ref, watch, onScopeDispose } from "vue";
import { useService } from "~/composables/useService.js";
import Icon from "~/components/ui/Icon.vue";
const props = defineProps({ imageUrl: String, name: String });
const { service } = useService();
const source = ref(""),
  error = ref(""),
  loading = ref(false);
let controller,
  blobUrl,
  version = 0;
function revoke() {
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = null;
}
watch(
  () => props.imageUrl,
  async (value) => {
    const current = ++version;
    controller?.abort();
    revoke();
    source.value = "";
    error.value = "";
    loading.value = false;
    if (!value) return;
    controller = new AbortController();
    loading.value = true;
    try {
      const blob = await service.imageContent(value, controller.signal);
      if (current !== version) return;
      blobUrl = URL.createObjectURL(blob);
      source.value = blobUrl;
    } catch (e) {
      if (current === version && e.name !== "AbortError")
        error.value = "Изображение недоступно";
    } finally {
      if (current === version) loading.value = false;
    }
  },
  { immediate: true },
);
onScopeDispose(() => {
  ++version;
  controller?.abort();
  revoke();
});
</script>
<template>
  <span class="product-image" :aria-busy="loading"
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
        (loading ? 'Загрузка изображения' : 'Изображение не предоставлено')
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
