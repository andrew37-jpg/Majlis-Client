<script setup>
import ProductImage from "./ProductImage.vue";
defineProps({ name: String, imageUrl: String });
</script>
<template>
  <span class="thumb product-thumbnail"
    ><ProductImage :name="name" :image-url="imageUrl"
  /></span>
</template>
<style scoped>
.product-thumbnail {
  flex-shrink: 0;
  overflow: hidden;
}
.product-thumbnail :deep(.product-image) {
  position: relative;
  overflow: hidden;
  min-height: 0;
}
.product-thumbnail :deep(img) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
