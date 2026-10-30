<script setup lang="ts">
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { watch } from "vue";
import { useResource } from "~/composables/useResource.ts";
import { useService } from "~/composables/useService.ts";
import { canChangeDelivery } from "~/services/delivery.ts";
const props = defineProps({ order: {type: Object as PropType<Order>, required: true} });
const { service } = useService();
const { data, error, status, loading, load } = useResource(async (signal) => {
  const code = props.order?.delivery?.pickupCode;
  return code ? service.pickupPoint(code, signal) : null;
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
      <strong>ПВЗ СДЭК · {{ order.delivery.pickupCode }}</strong>
    </p>
    <p v-if="loading" role="status">Загружаем адрес пункта…</p>
    <template v-else-if="data">
      <p>
        {{
          data.addressFull ||
          [data.city, data.address].filter(Boolean).join(", ")
        }}
      </p>
      <p v-if="data.workTime" class="muted">{{ data.workTime }}</p>
    </template>
    <template v-else-if="error">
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
