<script setup>
import { computed } from "vue";
import { dateRange, money } from "../../services/adapters/order.js";
defineEmits(["open", "pay", "history"]);
const props = defineProps({ order: Object, detail: Boolean });
const kind = computed(() => props.order?._demo?.kind);
const dateParts = computed(() =>
  dateRange(props.order.expectedFrom, props.order.expectedTo).split(" "),
);
const heading = computed(
  () =>
    ({
      unpaid: money(props.order.total, props.order.currency),
      checking: "Проверяем оплату",
      ready: "Можно забирать",
      cancelled: props.detail ? "Отменён" : "Заказ отменён",
      completed: "Получен",
    })[kind.value] ||
    dateRange(props.order.expectedFrom, props.order.expectedTo),
);
</script>
<template>
  <section class="hero">
    <button class="text-button hero-caption" @click="$emit('open')">
      {{ order.previewName || order.number }}
      <span v-if="!detail">
        {{
          kind === "unpaid"
            ? "· к оплате"
            : kind === "ready"
              ? "ждёт вас"
              : kind === "cancelled"
                ? ""
                : "приедет"
        }}
        ›</span
      >
    </button>
    <h1
      :class="{
        dates: !['ready', 'cancelled', 'completed', 'checking'].includes(kind),
        amount: kind === 'unpaid',
      }"
    >
      <template
        v-if="
          !['ready', 'cancelled', 'completed', 'checking', 'unpaid'].includes(
            kind,
          ) && dateParts.length === 2
        "
        >{{ dateParts[0] }} <em>{{ dateParts[1] }}</em></template
      ><template v-else>{{ heading }}</template>
    </h1>
    <small
      v-if="
        !['unpaid', 'ready', 'cancelled', 'completed', 'checking'].includes(
          kind,
        )
      "
      >ожидаемый срок</small
    >
    <div class="status-line">
      <span
        class="badge"
        :class="{
          green: ['transit', 'ready', 'completed'].includes(kind),
          amber: kind === 'unpaid',
          red: kind === 'delayed',
        }"
        >{{
          kind === "transit"
            ? "В срок"
            : kind === "delayed"
              ? "Задержка"
              : ["ready", "completed"].includes(kind)
                ? order.statusName
                : order._demo
                  ? order.paymentStatus
                  : order.statusName
        }}</span
      ><span>{{
        order._demo?.step
          ? `${order.statusName} · ${order._demo.step} из 8`
          : order.number
      }}</span>
    </div>
    <button
      v-if="kind === 'unpaid' && !detail"
      class="button primary"
      @click="$emit('pay')"
    >
      Перейти к оплате</button
    ><template v-if="!detail && ['transit', 'delayed', 'ready'].includes(kind)"
      ><div class="progress">
        <i
          v-for="n in 8"
          :key="n"
          :class="{
            done: n <= order._demo.step,
            current: n === order._demo.step,
          }"
        />
      </div>
      <button class="text-button progress-label" @click="$emit('history')">
        <span>США</span><span>Все этапы ›</span>
      </button></template
    >
    <p v-if="kind === 'checking'">
      Заказ сохранён, ничего не нужно делать заново.
    </p>
  </section>
</template>
