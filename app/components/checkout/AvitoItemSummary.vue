<script setup lang="ts">
import type { OrderItem } from "~/types/domain";
import ProductImage from "~/components/orders/ProductImage.vue";
import Icon from "~/components/ui/Icon.vue";
defineProps<{ item: OrderItem; i: number }>();
defineEmits<{ open: [] }>();
</script>
<template>
  <button class="av-item-open" @click="$emit('open')">
    <span class="av-thumb" :class="{ white: !i }"
      ><ProductImage
        v-if="!i"
        :image-url="item.imageUrl"
        :name="item.name" /><Icon v-else name="case" /></span
    ><span class="av-grow"
      ><b>{{ item.name }}</b
      ><small>{{
        i
          ? `${item.quantity ?? 1} шт.`
          : Object.values(item.attributes || {})
              .slice(0, 2)
              .join(" · ")
      }}</small></span
    >
  </button>
</template>
