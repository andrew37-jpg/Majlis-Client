<script setup lang="ts">
import type { CatalogProduct } from "~/types/catalog";
import ProductImage from "~/components/orders/ProductImage.vue";
import Icon from "~/components/ui/Icon.vue";
defineProps<{
  accessories: CatalogProduct[];
  remoteSource: boolean;
  isAdded: (p: CatalogProduct) => boolean;
  cardPrice: (p: CatalogProduct) => string | undefined;
  fmt: (price: string | number | null) => string;
}>();
defineEmits<{
  open: [product: CatalogProduct];
  toggle: [product: CatalogProduct];
}>();
</script>
<template>
  <div class="accessory-strip">
    <article
      v-for="a in accessories"
      :key="a.id"
      :class="{ added: isAdded(a) }"
    >
      <button
        class="accessory-info"
        :aria-label="'Подробнее: ' + a.name"
        @click="$emit('open', a)"
      >
        <span class="accessory-picture"
          ><ProductImage
            v-if="remoteSource"
            :image-url="a.image"
            :name="a.name" /><Icon v-else :name="a.icon" /></span
        ><span>{{ a.name }}</span
        ><strong>{{
          remoteSource ? cardPrice(a) : fmt(a.price)
        }}</strong></button
      ><button
        v-if="!remoteSource"
        class="accessory-add"
        :class="{ added: isAdded(a) }"
        :aria-label="(isAdded(a) ? 'Убрать ' : 'Добавить ') + a.name"
        @click="$emit('toggle', a)"
      >
        <Icon :name="isAdded(a) ? 'check' : 'plus'" />
      </button>
    </article>
  </div>
</template>
