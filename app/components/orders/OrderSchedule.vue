<script setup lang="ts">
import type { PropType } from "vue";
import type { OrderStatusEvent } from "~/types/order-contract";
import { computed } from "vue";
import { statusHistoryRows } from "~/services/order-schedule.ts";
import { eventDate } from "~/services/adapters/order.ts";
const props = defineProps({ statusHistory: Array as PropType<OrderStatusEvent[]>, statusCode: String });
const rows = computed(() => statusHistoryRows(props.statusHistory, props.statusCode));
</script>
<template>
  <section class="schedule-card" aria-label="История этапов заказа">
    <h2 class="sr-only">История этапов</h2>
    <p v-if="!rows.length" class="muted">История этапов пока не предоставлена.</p>
    <ol v-else>
      <li
        v-for="step in rows"
        :key="step.key"
        :class="`schedule-${step.state}`"
      >
        <span class="schedule-dot" aria-hidden="true" />
        <div>
          <strong>{{ step.name }}</strong>
          <small>{{
            step.state === "completed"
              ? "Завершён"
              : step.state === "active"
                ? "В работе"
                : "Запланирован"
          }}</small>
          <p v-if="step.description">{{ step.description }}</p>
          <small v-if="step.startedAt"
            >Начат: {{ eventDate(step.startedAt) }}</small
          >
        </div>
      </li>
    </ol>
  </section>
</template>
<style scoped>
.schedule-card {
  margin: 12px 0;
  padding: 20px 16px;
  border-radius: 23px;
  background: var(--surface);
  border: 1px solid var(--line);
}
h2 {
  font-size: 18px;
  margin-bottom: 20px;
}
ol {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  gap: 12px;
  padding-bottom: 22px;
  position: relative;
}
li:last-child {
  padding-bottom: 0;
}
li > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
li:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 5px;
  top: 16px;
  bottom: 0;
  width: 1px;
  background: var(--line);
}
.schedule-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid var(--muted);
  flex-shrink: 0;
  margin-top: 5px;
}
.schedule-completed .schedule-dot {
  background: var(--green);
  border-color: var(--green);
}
.schedule-active .schedule-dot {
  background: var(--accent);
  border-color: var(--accent);
}
small {
  display: block;
  margin-top: 4px;
  line-height: 1.4;
}
p {
  font-size: 13px;
}
</style>
