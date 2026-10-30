<script setup lang="ts">
import type { CatalogProduct } from "~/types/catalog";
import ProductImage from "~/components/orders/ProductImage.vue";
defineProps<{
  p: CatalogProduct;
  remoteSource: boolean;
  cardPrice: (p: CatalogProduct) => string | undefined;
  catalogSwatch: (c: CatalogProduct["colors"][number]) => string;
}>();
defineEmits<{ open: [product: CatalogProduct] }>();
</script>
<template>
  <article
    class="commerce-card"
    tabindex="0"
    role="button"
    :aria-label="p.name"
    @keydown.enter.self="$emit('open', p)"
    @keydown.space.prevent.self="$emit('open', p)"
    @click="$emit('open', p)"
  >
    <ProductImage v-if="remoteSource" :image-url="p.image" :name="p.name" /><img
      v-else
      :src="p.image"
      :alt="p.name"
    />
    <div>
      <small v-if="p.isNew" class="new">НОВИНКА</small><span>{{ p.name }}</span
      ><strong>{{ p.priceOnRequest ? "" : "от " }}{{ cardPrice(p) }}</strong
      ><small v-if="p.delivery">привезём {{ p.delivery }}</small>
      <div v-if="p.colors?.length" class="mini-swatches">
        <i
          v-for="c in p.colors"
          :key="c.name"
          :style="{ background: catalogSwatch(c) }"
          :title="c.name"
          role="img"
          :aria-label="c.name"
        />
      </div>
    </div>
  </article>
</template>
