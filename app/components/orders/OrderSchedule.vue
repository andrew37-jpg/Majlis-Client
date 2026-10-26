<script setup>
import { computed } from "vue";
import { scheduleRows } from "~/services/order-schedule.js";
import { eventDate } from "~/services/adapters/order.js";
const props = defineProps({ schedule: Array });
const rows = computed(() => scheduleRows(props.schedule));
</script>
<template>
  <section class="schedule-card" aria-label="Плановые этапы заказа">
    <h2 class="sr-only">Плановые этапы</h2>
    <p v-if="!rows.length" class="muted">План этапов не предоставлен.</p>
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
          <small v-if="step.expected">Ожидается: {{ step.expected }}</small>
          <small v-if="step.baseline && step.baseline !== step.expected"
            >Исходный план: {{ step.baseline }}</small
          >
          <small v-if="step.startedAt"
            >Начат: {{ eventDate(step.startedAt) }}</small
          >
          <small v-if="step.completedAt"
            >Завершён: {{ eventDate(step.completedAt) }}</small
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
