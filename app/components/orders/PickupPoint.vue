<script setup lang="ts">
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { computed, watch } from "vue";
import { pickupPointLocation } from "~/services/delivery-method";
import { useResource } from "~/composables/useResource.ts";
import { useService } from "~/composables/useService.ts";
import { canChangeDelivery } from "~/services/delivery.ts";
const props = defineProps({ order: {type: Object as PropType<Order>, required: true} });
const { service } = useService();
const { data, error, status, loading, load } = useResource(async (signal) => {
  const code = props.order?.delivery?.pickupCode;
  return code ? service.pickupPoint(code, signal) : null;
});
const address = computed(() => {
  const point = data.value;
  const resolved = point?.addressFull.trim() ||
    [point?.city.trim(), point?.address.trim()].filter(Boolean).join(", ");
  return resolved || pickupPointLocation(props.order.delivery);
});
watch(
  () => [
    props.order?.id,
    props.order?.revision,
    props.order?.delivery?.pickupCode,
  ],
  () => load(),
  { immediate: true },
);
</script>
<template>
  <div v-if="order?.delivery?.pickupCode" class="pickup-point">
    <p>
      <strong>Пункт выдачи СДЭК</strong>
    </p>
    <p v-if="address">{{ address }}</p>
    <p v-else-if="loading" role="status">Загружаем адрес пункта…</p>
    <p v-else-if="data">Адрес пункта пока не указан.</p>
    <p class="muted">Код пункта: {{ order.delivery.pickupCode }}</p>
    <p v-if="data?.workTime" class="muted">{{ data.workTime }}</p>
    <template v-if="error">
      <p role="alert">
        {{ status === 404 ? "Пункт не найден или больше недоступен." : error }}
      </p>
      <p v-if="status === 404 && canChangeDelivery(order)" class="muted">
        Выберите другой пункт в разделе выбора получения заказа.
      </p>
      <button type="button" class="button" @click="load">
        Повторить загрузку адреса
      </button>
    </template>
  </div>
</template>
<style scoped>
.pickup-point {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
