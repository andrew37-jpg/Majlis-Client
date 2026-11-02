<script setup lang="ts">
import { ref, watch } from "vue";
import Icon from "~/components/ui/Icon.vue";
const props = defineProps<{ imageUrl?: string | null; name?: string | null }>();
const failed = ref(false);
const loading = ref(false);
watch(() => props.imageUrl, (url) => {
  failed.value = false;
  loading.value = !!url;
}, { immediate: true });
function imageError() {
  failed.value = true;
  loading.value = false;
}
</script>
<template>
  <span class="product-image" :aria-busy="loading">
    <img
      v-if="imageUrl && !failed"
      :key="imageUrl"
      :src="imageUrl"
      :alt="name || 'Товар'"
      loading="lazy"
      decoding="async"
      @load="loading = false"
      @error="imageError"
    />
    <span v-else role="img" :aria-label="failed ? 'Изображение недоступно' : 'Изображение не предоставлено'">
      <Icon name="box" />
      <small v-if="failed">Изображение недоступно</small>
    </span>
  </span>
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
