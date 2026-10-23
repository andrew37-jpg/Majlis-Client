<script setup>
import Icon from "../ui/Icon.vue";
defineProps({ name: String });
</script>
<template>
  <span
    class="thumb no-image"
    role="img"
    :aria-label="name ? name + ': нет изображения' : 'Нет изображения'"
    ><Icon name="box" /><small>Нет изображения</small></span
  >
</template>
