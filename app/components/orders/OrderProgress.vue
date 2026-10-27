<script setup>
import { computed } from "vue";
import { orderProgress } from "~/services/order-presentation.js";
const props = defineProps({ order: Object, routeLabel: String });
defineEmits(["history"]);
const progress = computed(() => orderProgress(props.order));
</script>
<template>
  <template v-if="progress.total">
    <div
      class="client-progress"
      role="img"
      :aria-label="`Этапов завершено: ${progress.done} из ${progress.total}`"
    >
      <i
        v-for="(step, index) in progress.steps"
        :key="step.key"
        :class="{
          done: step.state === 'completed',
          current: index === progress.current,
        }"
      />
    </div>
    <div class="client-progress-caption">
      <span>{{
        routeLabel || progress.steps[progress.current]?.name || order.statusName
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
