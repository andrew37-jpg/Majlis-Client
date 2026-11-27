<script setup lang="ts">
import { NuxtLink } from "#components";
import type { CatalogProduct } from "~/types/catalog";
import ProductImage from "~/components/orders/ProductImage.vue";
defineProps<{
  p: CatalogProduct;
  remoteSource: boolean;
  cardPrice: (p: CatalogProduct) => string | undefined;
  catalogSwatch: (c: CatalogProduct["colors"][number]) => string;
}>();
defineEmits<{ select: [product: CatalogProduct] }>();
</script>
<template>
  <NuxtLink
    class="commerce-card"
    :to="{ path: '/catalog', query: { product: p.id } }"
    aria-current-value="false"
    :aria-label="p.name"
    @click.left.exact="$emit('select', p)"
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
  </NuxtLink>
</template>
