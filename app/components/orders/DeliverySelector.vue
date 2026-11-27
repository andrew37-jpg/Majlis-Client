<script setup lang="ts">
import type { Order, DeliverySelection } from "~/types/domain";
import { computed, ref, watch } from "vue";
import { useRouter } from "#imports";
import { useApp } from "~/stores/app";
import CdekWidget from "./CdekWidget.vue";
import DeliveryAreaNotice from "./DeliveryAreaNotice.vue";
import { useDeliveryArea } from "~/composables/useDeliveryArea";
import { canChangeDelivery } from "~/services/delivery.ts";
import { confirmedDelivery } from "~/services/delivery-method";
import { OFFICE_ADDRESS } from "~/services/delivery-geography";
const props = defineProps<{ order: Order; disabled?: boolean }>();
const emit = defineEmits<{ save: [delivery: DeliverySelection] }>();
const app = useApp();
const router = useRouter();
const enteredCity = ref("");
const city = computed(
  () => props.order.delivery?.city?.trim() || enteredCity.value.trim(),
);
const address = computed(() => props.order.delivery?.address);
const { area, detected, inRegion, regionalCdek, available, reset } =
  useDeliveryArea(city, address);
const conflicting = computed(
  () => confirmedDelivery(props.order) === "conflict",
);
const method = computed(() => (conflicting.value ? "" : available.value));
const showMap = ref(false);
const draftPickup = ref("");
watch(
  () => [props.order.id, props.order.revision],
  () => {
    enteredCity.value = "";
    reset();
    clearPoint();
  },
);
function clearPoint() {
  draftPickup.value = "";
  showMap.value = false;
}
watch([method, city], clearPoint, { flush: "sync" });
function openOrderChat() {
  app.sheet = null;
  void router.push({ path: "/chats", query: { order: props.order.id } });
}
function save(code?: string) {
  if (props.disabled || !canChangeDelivery(props.order)) return;
  const revision = props.order.revision;
  if (method.value === "pickup")
    emit("save", { revision, method: "ivanovo_office" });
  if (method.value === "cdek" && code)
    emit("save", { revision, method: "cdek_pickup", pickupCode: code });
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
      <template v-if="!conflicting">
        <label v-if="!order.delivery?.city?.trim()" class="city-field"
          >Город доставки
          <input
            v-model="enteredCity"
            autocomplete="address-level2"
            placeholder="Введите город"
          />
        </label>
        <DeliveryAreaNotice
          v-model:in-region="inRegion"
          v-model:regional-cdek="regionalCdek"
          :detected="detected"
          :area="area"
        >
          <button class="button" type="button" @click="openOrderChat">
            Согласовать адрес с менеджером
          </button>
        </DeliveryAreaNotice>
      </template>
      <template v-if="conflicting || method === 'moscowCourier'">
        <p class="muted">
          {{
            conflicting
              ? "В заказе указаны разные способы получения. Уточните доставку у менеджера."
              : "Курьер по Москве. Согласуйте точный адрес с менеджером в чате заказа."
          }}
        </p>
        <p v-if="!conflicting && order.delivery?.address">
          {{ order.delivery.address }}
        </p>
        <button class="button" type="button" @click="openOrderChat">
          Согласовать адрес с менеджером
        </button>
      </template>
      <p v-if="method === 'pickup'">
        Самовывоз из офиса MAJLIS бесплатно · {{ OFFICE_ADDRESS }}
      </p>
      <template v-if="method === 'cdek'">
        <p class="muted">
          Доставка СДЭК. Выберите пункт выдачи на карте. Расчёт СДЭК не
          добавляется к сумме оплаты заказа.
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
          :city="city"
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
        v-if="method === 'pickup'"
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
.city-field {
  display: grid;
  gap: 6px;
}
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
