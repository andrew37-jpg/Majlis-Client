<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useApp } from "../stores/app.js";
import { service } from "../services/index.js";
import { useResource } from "../composables/useResource.js";
import Icon from "../components/ui/Icon.vue";
import ResourceState from "../components/ui/ResourceState.vue";
const app = useApp(),
  month = ref(new Date(app.isMock ? "2026-10-01T12:00:00" : "").getTime());
if (!Number.isFinite(month.value)) month.value = Date.now();
const { data, error, loading, load } = useResource(async (signal) => {
  const [profile, summary, page, accounts] = await Promise.all([
    service.profile(signal),
    service.summary(signal),
    service.orders({ scope: "active", limit: 100, offset: 0 }, signal),
    service.accounts(),
  ]);
  app.profile = profile;
  return { summary, orders: page.items, accounts, hasMore: page.hasMore };
});
onMounted(load);
watch(
  () => app.sheet,
  (value, previous) => {
    if (!value && previous?.type === "accounts") load();
  },
);
const title = computed(() =>
  new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" })
    .format(new Date(month.value))
    .replace(" г.", ""),
);
const days = computed(() => {
  const d = new Date(month.value);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const skip = (first.getDay() + 6) % 7;
  return Array.from(
    {
      length:
        35 +
        (skip + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() > 35
          ? 7
          : 0),
    },
    (_, i) => {
      const v = new Date(d.getFullYear(), d.getMonth(), i - skip + 1);
      const iso = `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
      return {
        n: v.getDate(),
        iso,
        current: v.getMonth() === d.getMonth(),
        delivery: data.value?.orders.some(
          (o) =>
            o.expectedFrom &&
            iso >= o.expectedFrom &&
            iso <= (o.expectedTo || o.expectedFrom),
        ),
      };
    },
  );
});
function shift(n) {
  const d = new Date(month.value);
  month.value = new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
}
function toggle(key) {
  if (app.isMock) app[key] = !app[key];
  else app.unavailable();
}
</script>
<template>
  <h1 class="page-title">Профиль</h1>
  <ResourceState :loading="loading" :error="error" @retry="load"
    ><template v-if="data"
      ><button
        class="identity profile-identity text-button"
        @click="app.open('name')"
      >
        <span class="avatar">{{
          app.profile?.user?.displayName?.[0] || "А"
        }}</span
        ><span
          >{{ app.profile?.user?.displayName || "Клиент"
          }}<small
            >{{ data.summary.total }} заказов · ID
            {{ app.profile?.user?.providerUserId }}</small
          ></span
        >
      </button>
      <div class="section-label">Календарь доставок</div>
      <div class="card calendar">
        <div class="split">
          <button
            class="text-button"
            aria-label="Предыдущий месяц"
            @click="shift(-1)"
          >
            ‹
          </button>
          <h3>{{ title }}</h3>
          <button
            class="text-button"
            aria-label="Следующий месяц"
            @click="shift(1)"
          >
            ›
          </button>
        </div>
        <div class="calendar-grid">
          <small
            v-for="d in ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']"
            :key="d"
            >{{ d }}</small
          ><button
            v-for="d in days"
            :key="d.iso"
            :class="{ muted: !d.current, delivery: d.delivery }"
            :aria-label="d.iso"
            @click="
              app.open('day', {
                date: d.iso,
                orders: data.orders.filter(
                  (o) =>
                    o.expectedFrom &&
                    d.iso >= o.expectedFrom &&
                    d.iso <= (o.expectedTo || o.expectedFrom),
                ),
              })
            "
          >
            {{ d.n }}
          </button>
        </div>
        <small>Ожидаемые даты доставки</small>
        <p v-if="data.hasMore" class="muted">
          Показаны даты первых 100 активных заказов.
        </p>
      </div>
      <button
        class="button"
        @click="app.open('calendar', { orders: data.orders })"
      >
        <Icon name="calendar" />Добавить даты в календарь телефона
      </button>
      <div class="section-label">Заказы</div>
      <button class="card row full" @click="app.open('bind')">
        <span class="thumb"><Icon name="link" /></span
        ><span class="row-content"
          ><strong>Привязать заказ по коду</strong
          ><small>код из ссылки менеджера</small></span
        ><Icon name="arrow" />
      </button>
      <div class="section-label">Уведомления</div>
      <div class="card">
        <button
          class="row full"
          role="switch"
          :aria-checked="app.notifications"
          @click="toggle('notifications')"
        >
          <span class="row-content"
            ><strong>Статусы в чат бота</strong
            ><small>оплата, этапы, срок, трек, отмена</small></span
          ><i class="switch" :class="{ on: app.notifications }" /></button
        ><button
          class="row full"
          role="switch"
          :aria-checked="app.vibration"
          @click="toggle('vibration')"
        >
          <span class="row-content"
            ><strong>Вибрация</strong><small>отклик на нажатия</small></span
          ><i class="switch" :class="{ on: app.vibration }" />
        </button>
      </div>
      <div class="section-label">Аккаунты</div>
      <div class="card">
        <div v-for="a in data.accounts" :key="a.identityId" class="row">
          <span>{{ a.provider }}</span
          ><span>{{ a.displayName || a.username || "Аккаунт" }}</span>
        </div>
        <button class="row full" @click="app.open('accounts')">
          Добавить аккаунт другого мессенджера<Icon name="arrow" />
        </button>
      </div>
      <button class="button" @click="app.open('about')">
        Как мы работаем<Icon name="arrow" /></button
      ><button class="text-button correction" @click="app.logout">
        Выйти из аккаунта
      </button></template
    ></ResourceState
  >
</template>
