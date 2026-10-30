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
      role="img"
      :aria-label="progress.current >= 0
        ? `Текущий этап: ${progress.steps[progress.current]?.name}. ${progress.current + 1} из ${progress.total}.`
        : `График поставки: ${progress.total} этапов. Текущий статус: ${order.statusName}.`"
    >
      <i
        v-for="(step, index) in progress.steps"
        :key="step.key"
        aria-hidden="true"
        :class="{
          done: step.state === 'completed',
          current: index === progress.current,
        }"
      />
    </div>
    <div class="client-progress-caption">
      <span>{{
        routeLabel || order.route || "Поставка в Москву"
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
