<script setup lang="ts">
import type { CatalogProduct } from "~/types/catalog";
defineProps<{
  product: CatalogProduct;
  models: CatalogProduct[];
  cardPrice: (product: CatalogProduct) => string | undefined;
}>();
defineEmits<{ select: [product: CatalogProduct] }>();
</script>
<template>
  <div class="model-options">
    <button
      v-for="p in models"
      :key="p.id"
      :class="{ selected: p.id === product.id }"
      :aria-pressed="p.id === product.id"
      @click="p.id !== product.id && $emit('select', p)"
    >
      {{ p.name.replace("iPhone ", "")
      }}<small
        ><template v-if="p.size">{{ p.size }} · </template
        >{{ p.priceOnRequest ? p.priceLabel : "от " + cardPrice(p) }}</small
      >
    </button>
  </div>
</template>
