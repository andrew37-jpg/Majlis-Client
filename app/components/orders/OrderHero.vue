<script setup>
import { computed } from "vue";
import { dateRange } from "../../services/adapters/order.js";
defineEmits(["open", "history"]);
const props = defineProps({ order: Object, detail: Boolean });
const heading = computed(() =>
  dateRange(props.order.expectedFrom, props.order.expectedTo),
);
</script>
<template>
  <section class="hero">
    <button class="text-button hero-caption" @click="$emit('open')">
      {{ order.previewName || order.number || "Заказ" }} <span>›</span>
    </button>
    <h1 class="dates" :class="{ 'dates-pending': !order.expectedFrom }">{{ heading }}</h1>
    <small v-if="order.expectedFrom">ожидаемый срок</small>
    <div class="status-line">
      <span class="badge">{{ order.statusName }}</span
      ><span>{{ order.number }}</span>
    </div>
    <button
      v-if="!detail"
      class="text-button progress-label"
      @click="$emit('history')"
    >
      Все этапы ›
    </button>
  </section>
</template>
