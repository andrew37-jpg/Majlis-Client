<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useApp } from "../stores/app.js";
import { fixtures } from "../services/mock/index.js";
import Icon from "../components/ui/Icon.vue";
const route = useRoute(),
  router = useRouter(),
  app = useApp();
const states = {
  paid: [
    "Оплата получена",
    "118 000 ₽ · заказ MJL-001058. Демонстрационный результат оплаты.",
    "check",
  ],
  failed: [
    "Оплата не прошла",
    "Демонстрация отказа банка. Заказ сохранён, оплату можно повторить.",
    "alert",
  ],
  checking: [
    "Проверяем оплату",
    "Заказ сохранён, ничего не нужно делать заново.",
    "shield",
  ],
  bound: [
    "Заказ уже привязан",
    "Заказ открыт в другом аккаунте Telegram. Если это ваш заказ, обратитесь к менеджеру.",
    "shield",
  ],
  expired: [
    "Ссылка не действует",
    "Заказ отменён, оплатить его по этой ссылке нельзя. Если это ошибка, напишите менеджеру.",
    "link",
  ],
  missing: [
    "Ссылка не найдена",
    "Проверьте, что ссылка скопирована полностью, или попросите менеджера прислать её ещё раз.",
    "link",
  ],
};
const state = computed(() =>
  app.isMock
    ? states[route.params.state] || states.missing
    : [
        "Ссылка недоступна",
        "Откройте заказ из списка. Если он отсутствует, свяжитесь с менеджером.",
        "link",
      ],
);
</script>
<template>
  <section class="result">
    <span
      class="result-icon"
      :class="{ white: app.isMock && route.params.state === 'paid' }"
      ><Icon :name="state[2]"
    /></span>
    <h1>{{ state[0] }}</h1>
    <p>{{ state[1] }}</p>
    <div
      v-if="app.isMock && route.params.state === 'checking'"
      class="spinner"
    />
    <button
      v-if="route.params.state !== 'paid'"
      class="button primary"
      @click="router.push('/manager')"
    >
      <Icon name="chat" />Написать менеджеру</button
    ><button
      v-if="app.isMock && route.params.state === 'paid'"
      class="card row full"
      @click="app.notifications = !app.notifications"
    >
      <span
        >Присылать статусы в бот?<small
          >одно сообщение на каждый новый этап</small
        ></span
      ><i class="switch" :class="{ on: app.notifications }" /></button
    ><button
      v-if="app.isMock && ['paid', 'failed'].includes(route.params.state)"
      class="button primary bottom-action"
      @click="
        route.params.state === 'paid'
          ? router.push('/orders/' + fixtures[2].id)
          : app.open('payment', { order: fixtures[2] })
      "
    >
      {{
        route.params.state === "paid" ? "Открыть заказ" : "Повторить оплату"
      }}</button
    ><button v-else class="button" @click="router.push('/')">На главную</button>
  </section>
</template>
