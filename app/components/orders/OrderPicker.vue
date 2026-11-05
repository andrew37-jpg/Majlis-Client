<script setup lang="ts">
import type { Order } from "~/types/domain";
import { orderDestination } from "~/services/order-destination.ts";
defineProps<{ orders: Order[]; selectedId?: string }>();
defineEmits<{ select: [id: string] }>();
</script>
<template>
  <section class="order-picker" aria-label="Выбор заказа для отслеживания">
    <p>Отслеживать заказ</p>
    <div class="order-picker-options">
      <button
        v-for="order in orders"
        :key="order.id"
        type="button"
        :aria-pressed="order.id === selectedId"
        @click="$emit('select', order.id)"
      >
        <strong>{{ order.previewName || order.number }}</strong>
        <span>{{ order.number }}</span>
        <small>{{ orderDestination(order).label }}</small>
      </button>
    </div>
  </section>
</template>
<style scoped>
.order-picker {
  margin: 20px 0;
  min-width: 0;
}
.order-picker > p {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--muted);
}
.order-picker-options {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 3px 3px 8px;
}
button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  flex: 0 0 calc((100% - 8px) / 2);
  min-width: 144px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: #0b1235ba;
  text-align: left;
  color: var(--text);
}
button[aria-pressed="true"] {
  border-color: var(--accent);
  background: #b5bfff26;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
strong {
  font-size: 13px;
  line-height: 1.4;
  font-weight: 500;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
span,
small {
  font-size: 11px;
  line-height: 1.4;
  color: #b7bdd9;
  overflow-wrap: anywhere;
}
</style>
