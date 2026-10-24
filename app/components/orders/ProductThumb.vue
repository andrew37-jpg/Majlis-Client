<script setup>
import { computed } from "vue";
import Icon from "../ui/Icon.vue";
import { safeUrl } from "~/integrations/telegram/index.js";
const props = defineProps({ name: String, imageUrl: String });
const source = computed(() => safeUrl(props.imageUrl));
</script>
<template>
  <span v-if="source" class="thumb product-thumbnail"
    ><img
      :src="source"
      :alt="name || 'Товар'"
      loading="lazy"
      referrerpolicy="no-referrer"
  /></span>
  <span
    v-else
    class="thumb no-image"
    role="img"
    :aria-label="name ? name + ': нет изображения' : 'Нет изображения'"
    ><Icon name="box" /><small>Нет изображения</small></span
  >
</template>
<style scoped>
.product-thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: inherit;
}
</style>
