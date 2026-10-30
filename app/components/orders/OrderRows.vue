<script setup lang="ts">
import { supplyDateLabel } from "~/services/order-dates.ts";
import type { PropType } from "vue";
import type { Order } from "~/types/domain";
import ProductThumb from "./ProductThumb.vue";
import Icon from "../ui/Icon.vue";
import { eventDate } from "../../services/adapters/order.ts";
defineProps({ orders: Array as PropType<Order[]>, home: Boolean });
defineEmits<{ "select": [order: Order] }>();
</script>
<template>
  <div class="card rows" :class="{ 'home-order-rows': home }">
    <button
      v-for="o in orders"
      :key="o.id"
      class="row"
      :class="{ 'home-completed-row': home && o.isCompleted }"
      @click="$emit('select', o)"
    >
      <ProductThumb
        :name="o.previewName"
        :image-url="o.items?.[0]?.imageUrl"
      /><span class="row-content"
        ><strong>{{ o.previewName || o.number }}</strong
        ><small
          ><i v-if="home" class="home-order-dot" aria-hidden="true" />{{
            o.statusName
          }}<template v-if="!home"> · {{ o.number }}</template></small
        ></span
      ><b class="row-value">{{
        o.isCompleted
          ? home && o.delivery?.deliveredAt
            ? eventDate(o.delivery.deliveredAt)
            : o.statusName
          : supplyDateLabel(o)
      }}</b>
    </button>
  </div>
</template>

<style scoped>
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
.home-order-rows .thumb {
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
  white-space: nowrap;
}
.home-completed-row .row-value {
  color: var(--muted);
}
</style>
<style scoped>
/* Existing shared .row-value has !important; constrain the override to home. */
.home-order-rows .row-value {
  font-size: 15px !important;
  max-width: none;
}
</style>
