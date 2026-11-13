<script setup lang="ts">
import OrderDestination from "./OrderDestination.vue";
import type { Order } from "~/types/domain";
import { computed } from "vue";
import { detailTrackingRows } from "~/services/order-detail-presentation.ts";
const props = defineProps<{ order: Order }>();
const rows = computed(() => detailTrackingRows(props.order));
const hasPlanned = computed(() =>
  rows.value.some((row) => row.state === "planned"),
);
</script>
<template>
  <section class="detail-timeline card" aria-label="Этапы и события заказа">
    <p class="detail-plan-heading">Поставка до склада в Москве</p>
    <ol v-if="rows.length">
      <li
        v-for="step in rows"
        :key="step.key"
        :class="'step-' + step.state"
        :data-source="step.source"
        :aria-current="step.state === 'active' ? 'step' : undefined"
      >
        <i aria-hidden="true" />
        <div class="detail-step-copy">
          <strong :title="step.fullName">{{ step.name }}</strong>
          <small v-if="step.state === 'active'">
            сейчас здесь<template v-if="step.startedAt">
              · {{ step.date }}</template
            >
          </small>
          <span v-else-if="step.state === 'planned'" class="sr-only"
            >Предстоит</span
          >
        </div>
        <time v-if="step.startedAt" :datetime="step.startedAt">{{
          step.date
        }}</time>
        <span v-else class="detail-step-date">
          <span aria-hidden="true">—</span>
          <span class="sr-only">Дата пока не указана</span>
        </span>
      </li>
    </ol>
    <p v-else class="muted">Опубликованных этапов пока нет.</p>
    <p v-if="hasPlanned" class="detail-plan-note">
      Предстоящие этапы — по графику поставки. Даты появятся после
      подтверждения.
    </p>
    <div class="detail-destination"><OrderDestination :order="order" /></div>
  </section>
</template>
<style scoped>
.detail-plan-heading {
  margin: 0 0 16px;
  font-size: 12px;
  color: var(--muted);
}
.detail-destination {
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.detail-timeline {
  margin: 8px -6px 0;
  width: calc(100% + 12px);
  padding: 20px 16px;
}
ol {
  list-style: none;
  margin: 0;
  padding: 0;
}
li {
  display: flex;
  position: relative;
  gap: 18px;
  min-height: 44px;
  padding-bottom: 18px;
  color: #92939f;
}
li:last-child {
  padding-bottom: 0;
  min-height: 18px;
}
li:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 5px;
  top: 12px;
  bottom: 0;
  width: 1px;
  background: #ffffff26;
}
li.step-completed::before {
  background: #fff;
}
li > i {
  position: relative;
  z-index: 1;
  width: 11px;
  height: 11px;
  margin-top: 4px;
  border-radius: 50%;
  border: 1.5px solid #636573;
  flex-shrink: 0;
}
.step-completed > i {
  border-color: white;
  background: white;
}
.step-active > i {
  background: #3045ff;
  border: 3px solid white;
  box-shadow: 0 0 0 1px white;
}
.detail-step-copy {
  flex: 1;
  min-width: 0;
}
.detail-step-copy strong {
  font: 400 14px/1.4 var(--font);
  overflow-wrap: anywhere;
}
.step-completed,
.step-active {
  color: #fff;
}
small {
  display: block;
  font-size: 12px;
  line-height: 1.4;
  margin-top: 3px;
}
.step-active small {
  color: #b5bfff;
}
time,
.detail-step-date {
  font: 400 12px/1.4 var(--font);
  color: #90919c;
  white-space: nowrap;
}
.detail-plan-note {
  border-top: 1px solid var(--line);
  margin: 18px 0 0;
  padding-top: 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
</style>
