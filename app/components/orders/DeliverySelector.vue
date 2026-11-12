<script setup lang="ts">
import type { Order, DeliverySelection } from "~/types/domain";
import type { PropType } from "vue";
import { ref, watch } from "vue";
import CdekWidget from "./CdekWidget.vue";
import { canChangeDelivery } from "~/services/delivery.ts";
import { confirmedDelivery } from "~/services/delivery-method";
import { deliveryMode, OFFICE_ADDRESS } from "~/services/delivery-selection.ts";
const props = defineProps({ order: {type: Object as PropType<Order>, required: true}, disabled: Boolean });
const emit = defineEmits<{ "save": [delivery: DeliverySelection] }>();
const method = ref(""),
  showMap = ref(false),
  draftPickup = ref("");
watch(
  () => [props.order?.id, props.order?.revision],
  () => {
    method.value =
      confirmedDelivery(props.order) === "ivanovo_office"
        ? "ivanovo_office"
        : deliveryMode(props.order) === "courier"
          ? "courier"
          : "";
    draftPickup.value = "";
    showMap.value = false;
  },
  { immediate: true },
);
watch(method, () => {
  draftPickup.value = "";
  showMap.value = false;
});
function save(code?: string) {
  if (
    props.disabled ||
    !canChangeDelivery(props.order) ||
    !["ivanovo_office", "cdek_pickup"].includes(method.value)
  )
    return;
  emit("save", {
    revision: props.order.revision,
    method: method.value,
    ...(method.value === "cdek_pickup" ? { pickupCode: code } : {}),
  });
}
</script>
<template>
  <section v-if="canChangeDelivery(order)" class="card delivery-selector">
    <h3>
      {{
        order.requiresDeliverySelection
          ? "Выберите получение заказа"
          : "Изменить способ получения"
      }}
    </h3>
    <fieldset :disabled="disabled">
      <label class="choice"
        ><input v-model="method" type="radio" value="ivanovo_office" />Бесплатно
        в офисе MAJLIS — {{ OFFICE_ADDRESS }}</label
      >
      <label v-if="deliveryMode(order) === 'courier'" class="choice"
        ><input v-model="method" type="radio" value="courier" />Курьер по
        Москве</label
      >
      <p v-if="method === 'courier'" role="status" class="muted">
        {{
          order.delivery?.address ||
          "Адрес курьера пока можно согласовать с менеджером. Сохранение адреса в приложении ещё недоступно."
        }}
      </p>
      <label v-if="deliveryMode(order) !== 'courier'" class="choice"
        ><input v-model="method" type="radio" value="cdek_pickup" />Пункт выдачи
        СДЭК</label
      >
      <template v-if="method === 'cdek_pickup'">
        <p class="muted">
          Выберите ПВЗ на карте. Расчёт СДЭК не добавляется к сумме оплаты
          заказа.
        </p>
        <button
          v-if="!showMap"
          type="button"
          class="button"
          @click="showMap = true"
        >
          Открыть карту СДЭК
        </button>
        <CdekWidget
          v-if="showMap"
          :disabled="disabled"
          @choose="(code) => (draftPickup = code)"
        />
        <button
          v-if="draftPickup"
          class="button primary"
          :disabled="disabled"
          @click="save(draftPickup)"
        >
          Выбрать · {{ draftPickup }}
        </button>
      </template>
      <button
        v-if="method === 'ivanovo_office'"
        type="button"
        class="button primary"
        :disabled="disabled"
        @click="save()"
      >
        {{ disabled ? "Сохраняем…" : "Получить в офисе Иваново" }}
      </button>
      <p v-if="disabled" role="status">Сохраняем способ получения…</p>
    </fieldset>
  </section>
</template>
<style scoped>
fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.delivery-selector {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
