<script setup lang="ts">
import type { OrderItem } from "~/types/domain";
import ProductImage from "~/components/orders/ProductImage.vue";
defineProps<{ i: OrderItem; amount: string }>();
defineEmits<{ open: [] }>();
</script>
<template>
  <button class="buyer-row" @click="$emit('open')">
    <span class="buyer-thumb"
      ><ProductImage :image-url="i.imageUrl" :name="i.name"
    /></span>
    <span class="buyer-grow">
      <b>{{ i.name }}</b
      ><small
        >{{ Object.values(i.attributes || {}).join(" · ") }} ·
        {{ i.quantity ?? "—" }} шт.</small
      >
    </span>
    <strong>{{ amount }}</strong>
  </button>
</template>
<style scoped lang="scss" src="./live-theme.scss"></style>
