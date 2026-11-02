<script setup lang="ts">
import type { Order } from "~/types/domain";
import { money } from "~/services/adapters/order";
import ProductThumb from "./ProductThumb.vue";
import Icon from "~/components/ui/Icon.vue";
defineProps<{ order: Order }>();
defineEmits<{ external: [url: string] }>();
</script>
<template>
  <div id="detail-items" class="detail-items">
    <p v-if="!order.items">Состав не передан сервером.</p>
    <p v-else-if="!order.items.length">В заказе нет позиций.</p>
    <div v-for="item in order.items" :key="item.id" class="detail-item">
      <ProductThumb
        v-if="item.imageUrl"
        :name="item.name"
        :image-url="item.imageUrl"
      />
      <div class="detail-item-copy">
        <div class="split">
          <span>{{ item.name }}</span
          ><b>{{ money(item.lineAmount, order.currency) }}</b>
        </div>
        <small
          >{{ Object.values(item.attributes || {}).join(", ")
          }}<template v-if="Object.keys(item.attributes || {}).length">
            · </template
          >{{ item.quantity ?? "—" }} шт.<template
            v-if="item.unitPrice != null"
          >
            × {{ money(item.unitPrice, order.currency) }}</template
          ></small
        ><button
          v-if="item.productUrl"
          class="detail-product-link"
          @click="$emit('external', item.productUrl)"
        >
          Товар в магазине<Icon name="external" />
        </button>
      </div>
    </div>
    <div class="split detail-delivery-amount">
      <small>Доставка до {{ order.delivery?.carrier || "получателя" }}</small
      ><span>{{ money(order.deliveryAmount, order.currency) }}</span>
    </div>
  </div>
</template>
<style scoped>
.detail-items {
  padding: 0 0 14px 52px;
  border-bottom: 1px solid var(--line);
}
.detail-item {
  display: flex;
  gap: 12px;
  margin: 0 0 16px;
  align-items: flex-start;
}
.detail-item :deep(.thumb) {
  width: 42px;
  height: 42px;
}
.detail-item-copy {
  min-width: 0;
  flex: 1;
}
.detail-item-copy .split {
  align-items: baseline;
  gap: 12px;
  font-size: 14px;
  line-height: 1.4;
}
.detail-item-copy b {
  font-size: 14px;
  font-weight: 400;
  white-space: nowrap;
}
.detail-item-copy small {
  display: block;
  line-height: 1.5;
  margin-top: 3px;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.detail-product-link {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.4;
  color: #b5bfff;
  text-align: left;
}
.detail-product-link svg {
  width: 12px;
  height: 12px;
}
.detail-delivery-amount {
  align-items: baseline;
  gap: 12px;
  font-size: 14px;
}
.detail-delivery-amount span {
  white-space: nowrap;
}
@media (max-width: 359px) {
  .detail-items {
    padding-left: 0;
  }
}
</style>
