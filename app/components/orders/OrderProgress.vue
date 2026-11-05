<script setup lang="ts">
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { computed } from "vue";
import { orderProgress } from "~/services/order-presentation.ts";
const props = defineProps({ order: {type: Object as PropType<Order>, required: true}, routeLabel: String });
defineEmits<{ "history": [] }>();
const progress = computed(() => orderProgress(props.order));
</script>
<template>
  <template v-if="progress.total">
    <div
      class="client-progress"
      :class="{ 'awaiting-supply': progress.awaitingSupply }"
      role="img"
      :aria-label="progress.awaitingSupply
        ? `Заказ подтверждён. Ожидает начала поставки: ${progress.total} этапов.`
        : progress.current >= 0
        ? `Текущий этап: ${progress.steps[progress.current]?.name}. ${progress.current + 1} из ${progress.total}.`
        : `График поставки: ${progress.total} этапов. Текущий статус: ${order.statusName}.`"
    >
      <i
        v-for="(step, index) in progress.steps"
        :key="step.key"
        aria-hidden="true"
        :class="{
          done: progress.current >= 0 && index < progress.current,
          current: index === progress.current,
        }"
      />
    </div>
    <div class="client-progress-caption">
      <span>{{
        progress.awaitingSupply ? "Ожидает начала поставки" : routeLabel || order.route || "Поставка в Москву"
      }}</span
      ><button class="text-button" @click="$emit('history')">
        Все этапы ›
      </button>
    </div>
  </template>
  <button v-else class="text-button progress-label" @click="$emit('history')">
    Все этапы ›
  </button>
</template>

<style scoped>
.client-progress .current {
  background: #fff;
}
.client-progress-caption > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.client-progress-caption .text-button {
  flex-shrink: 0;
  white-space: nowrap;
  min-height: 32px;
  margin-block: -8px;
  padding-block: 8px;
  font-size: 12px;
}
</style>

<style scoped>
/* Confirmation marks the start, without claiming the first supply step is done. */
.client-progress.awaiting-supply {
  position: relative;
}
.client-progress.awaiting-supply::before {
  content: "";
  position: absolute;
  z-index: 1;
  inset-inline-start: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 3px #b5bfff55;
}
</style>
