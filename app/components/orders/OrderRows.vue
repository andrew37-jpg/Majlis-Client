<script setup lang="ts">
import { hasReceiptDate, isReceivedOrder } from "~/services/receipt";
import { orderDestination } from "~/services/order-destination.ts";
import { orderArrival } from "~/services/order-dates.ts";
import { computed, type PropType } from "vue";
import { orderStageLabel } from "~/services/order-presentation.ts";
import type { Order } from "~/types/domain";
import ProductThumb from "./ProductThumb.vue";
import { eventDate, orderThumbnailItem } from "~/services/adapters/order.ts";
const props = defineProps({ orders: Array as PropType<Order[]>, home: Boolean });
defineEmits<{ "select": [order: Order] }>();
const rows = computed(() => (props.orders || []).map(order => {
  const received = order.isCompleted && isReceivedOrder(order);
  const deliveredAt = order.delivery?.deliveredAt;
  const arrival = orderArrival(order);
  let value = arrival.label;
  if (order.isCompleted) {
    value = props.home ? "" : order.statusName || "";
    if (props.home && received && hasReceiptDate(deliveredAt)) value = eventDate(deliveredAt);
  }
  const count = Number(order.quantityCount);
  return {
    order,
    thumbnail: orderThumbnailItem(order),
    arrival, value,
    status: props.home ? received ? "Получен" : orderStageLabel(order) : order.statusName,
    count: Number.isSafeInteger(count) && count > 1 ? count : null,
  };
}));
</script>
<template>
  <div class="card rows" :class="{ 'home-order-rows': home }">
    <button
      v-for="{ order: o, thumbnail, status, count, arrival, value } in rows"
      :key="o.id"
      class="row"
      :class="{ 'home-completed-row': home && o.isCompleted }"
      @click="$emit('select', o)"
    >
      <span v-if="home" class="home-thumb-wrap">
        <ProductThumb class="home-row-thumbnail" :name="thumbnail?.name || o.previewName" :image-url="thumbnail?.imageUrl" />
        <small v-if="home && count" class="home-quantity" :aria-label="`Товаров: ${count}`">{{ count }}</small>
      </span><ProductThumb v-else :name="thumbnail?.name || o.previewName" :image-url="thumbnail?.imageUrl" /><span class="row-content"
        ><strong>{{ o.previewName || o.number }}</strong
        ><small
          ><i v-if="home" class="home-order-dot" aria-hidden="true" />{{
            status
          }}<template v-if="!home"> · {{ o.number }}</template></small
        ><span class="order-row-destination">{{ orderDestination(o).label }}</span></span
      ><b v-if="value" class="row-value">{{ value }}<small v-if="!o.isCompleted && arrival.source === 'supply'" class="row-date-context">склад Москва</small></b>
    </button>
  </div>
</template>

<style scoped>
.row-date-context { display: block; margin-top: 4px; font: 400 10px/1.35 var(--font); letter-spacing: normal; color: var(--muted); }
.order-row-destination { display: block; margin-top: 4px; font-size: 12px; line-height: 1.4; color: var(--muted); overflow-wrap: anywhere; }
.home-order-rows {
  margin-inline: -6px;
  width: calc(100% + 12px);
  padding: 0 16px;
}
.home-order-rows .row {
  width: 100%;
  padding: 14px 0;
  gap: 12px;
  text-align: left;
}
.home-order-rows .home-row-thumbnail {
  width: 42px;
  height: 42px;
}
.home-order-rows .row-content {
  min-width: 0;
}
.home-order-rows .row-content strong {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 15px;
  font-weight: 500;
}
.home-order-rows .row-content small {
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}
.home-order-dot {
  height: 7px;
  width: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #3ad28b;
}
.home-completed-row .home-order-dot {
  background: #747681;
}
.home-order-rows .row-value {
  font: 500 15px/1.2 var(--heading);
  letter-spacing: -0.04em;
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: right;
}
.home-completed-row .row-value {
  color: var(--muted);
}

/* Existing shared .row-value has !important; constrain the override to home. */
.home-order-rows .row-value {
  font-size: 15px !important;
  max-width: 40%;
}

.home-thumb-wrap {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}
.home-quantity {
  position: absolute;
  right: -4px;
  bottom: -3px;
  min-width: 17px;
  padding: 1px 4px;
  border-radius: 8px;
  background: #fff;
  color: #111320;
  font: 500 10px/1.2 var(--font);
  text-align: center;
}
.home-order-rows .row-content small {
  overflow-wrap: anywhere;
}
</style>
