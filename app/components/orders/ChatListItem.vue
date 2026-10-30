<script setup lang="ts">
import type { Order } from "~/types/domain";
import ProductThumb from "./ProductThumb.vue";
defineProps<{ order: Order }>();
defineEmits<{ open: [] }>();
</script>
<template>
  <button class="chat-list-row" @click="$emit('open')">
    <ProductThumb
      :name="order.previewName"
      :image-url="order.items?.[0]?.imageUrl"
    /><span class="row-content"
      ><strong>{{ order.previewName || order.number || "Заказ" }}</strong
      ><small>{{ order.chatPreview?.text || order.number }}</small
      ><small>{{ order.chatPreview?.stage || order.statusName }}</small></span
    ><span class="chat-list-aside"
      ><time>{{ order.chatPreview?.time }}</time
      ><b
        v-if="order.chatPreview?.unread"
        :key="String(order.chatPreview.unread)"
        >{{ order.chatPreview.unread }}</b
      ></span
    >
  </button>
</template>
