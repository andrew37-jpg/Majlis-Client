<script setup lang="ts">
import { computed } from "vue";
import type { Order } from "~/types/domain";
import { orderDestination } from "~/services/order-destination.ts";
const props = defineProps<{ order: Order }>();
const destination = computed(() => orderDestination(props.order));
</script>
<template>
  <p class="order-destination">
    <span>Получение заказа</span>
    <strong>{{ destination.label }}</strong>
  </p>
</template>
<style scoped>
.order-destination {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.order-destination span {
  color: var(--muted);
}
.order-destination strong {
  color: var(--text);
  font-weight: 500;
}
</style>
