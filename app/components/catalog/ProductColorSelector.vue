<script setup lang="ts">
import type { CatalogProduct } from "~/types/catalog";
defineProps<{
  colors: CatalogProduct["colors"];
  selected: number;
  swatch: (color: CatalogProduct["colors"][number]) => string;
}>();
defineEmits<{ select: [index: number] }>();
</script>
<template>
  <div class="color-options" role="group" aria-label="Цвет товара">
    <button
      v-for="(c, i) in colors"
      :key="c.name"
      :aria-label="c.name"
      :aria-pressed="selected === i"
      :class="{ 'is-color-selected': selected === i }"
      :style="{ background: swatch(c) }"
      :title="c.name"
      type="button"
      @click="$emit('select', i)"
    />
  </div>
</template>
