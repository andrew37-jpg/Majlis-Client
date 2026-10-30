<script setup lang="ts">
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { computed } from "vue";
import { detailTimeline } from "~/services/order-detail-presentation.ts";
import { eventDate } from "~/services/adapters/order.ts";
const props = defineProps({ order: {type: Object as PropType<Order>, required: true} });
const rows = computed(() => detailTimeline(props.order));
</script>
<template>
  <section class="detail-timeline card" aria-label="Этапы и события заказа">
    <ol v-if="rows.length">
      <li v-for="step in rows" :key="step.key" :class="'step-' + step.state">
        <i aria-hidden="true" />
        <div class="detail-step-copy">
          <strong>{{ step.name }}</strong
          ><small v-if="step.state === 'active'"
            >сейчас здесь · {{ eventDate(step.startedAt) }}</small
          ><small v-else-if="step.description"
            >{{ step.description }}</small
          >
        </div>
        <time>{{ step.date }}</time>
      </li>
    </ol>
    <p v-else class="muted">Опубликованных этапов пока нет.</p>
  </section>
</template>
<style scoped>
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
  gap: 16px;
  min-height: 44px;
  padding-bottom: 20px;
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
time {
  font: 400 12px/1.4 var(--font);
  color: #90919c;
  white-space: nowrap;
}
</style>
