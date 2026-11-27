<script setup lang="ts">
import type { CatalogProduct } from "~/types/catalog";
defineProps<{
  product: CatalogProduct;
  selected: number;
  fmt: (price: string | number | null) => string;
}>();
defineEmits<{ select: [index: number] }>();
</script>
<template>
  <div class="memory-options">
    <button
      v-for="(m, i) in product.memories"
      :key="m.label"
      :class="{ selected: selected === i }"
      :aria-pressed="selected === i"
      @click="$emit('select', i)"
    >
      <b>{{ m.label }}</b
      ><span>{{
        product.priceOnRequest ? product.priceLabel : fmt(m.price)
      }}</span>
    </button>
  </div>
</template>
