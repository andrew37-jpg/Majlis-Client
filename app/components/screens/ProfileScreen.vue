<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useApp } from "~/stores/app.js";
import { useService } from "~/composables/useService.js";
const { service } = useService();
import { useResource } from "~/composables/useResource.js";
import Icon from "~/components/ui/Icon.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
const app = useApp(),
  month = ref(Date.now());
const {
  data: profileData,
  error: profileError,
  loading: profileLoading,
  load: loadProfile,
} = useResource((signal) => service.profile(signal));
const {
  data: summary,
  error: summaryError,
  loading: summaryLoading,
  load: loadSummary,
} = useResource((signal) => service.summary(signal));
const {
  data: deliveries,
  error: deliveryError,
  loading: deliveryLoading,
  load: loadDeliveries,
} = useResource((signal) =>
  service.orders({ scope: "active", limit: 100, offset: 0 }, signal),
);
const {
  data: accounts,
  error: accountsError,
  loading: accountsLoading,
  load: loadAccounts,
} = useResource((signal) => service.accounts(signal));
onMounted(() => {
  loadProfile();
  loadSummary();
  loadDeliveries();
  loadAccounts();
});
watch(
  () => app.sheet,
  (value, previous) => {
    if (!value && previous?.type === "accounts") {
      loadProfile();
      loadAccounts();
    }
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
        delivery: deliveries.value?.items.some(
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
</script>
<template>
  <h1 class="page-title">Профиль</h1>
  <ResourceState
    :loading="profileLoading"
    :error="profileError"
    @retry="loadProfile"
  >
    <div v-if="profileData" class="identity profile-identity">
      <span class="avatar">{{
        profileData.user?.displayName?.[0] || "?"
      }}</span>
      <span
        >{{ profileData.user?.displayName || "Имя не указано"
        }}<small
          >ID {{ profileData.user?.providerUserId ?? "—" }} · Изменение имени
          пока недоступно</small
        ></span
      >
    </div>
  </ResourceState>
  <div class="section-label">Сводка заказов</div>
  <ResourceState
    :loading="summaryLoading"
    :error="summaryError"
    @retry="loadSummary"
  >
    <p v-if="summary" class="muted">
      Всего заказов: {{ summary.total ?? "—" }}
    </p>
  </ResourceState>
  <div class="section-label">Календарь доставок</div>
  <ResourceState
    :loading="deliveryLoading"
    :error="deliveryError"
    @retry="loadDeliveries"
  >
    <template v-if="deliveries">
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
          >
          <button
            v-for="d in days"
            :key="d.iso"
            :class="{ muted: !d.current, delivery: d.delivery }"
            :aria-label="d.iso"
            @click="
              app.open('day', {
                date: d.iso,
                orders: deliveries.items.filter(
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
        <p v-if="deliveries.hasMore !== false" class="muted">
          Показаны даты первых 100 активных заказов.
        </p>
      </div>
      <button
        class="button"
        :disabled="!deliveries.items.some((o) => o.expectedFrom)"
        @click="app.open('calendar', { orders: deliveries.items })"
      >
        <Icon name="calendar" />Добавить даты в календарь телефона
      </button>
    </template>
  </ResourceState>
  <div class="section-label">Заказы</div>
  <div class="card row full">
    <span class="thumb"><Icon name="link" /></span
    ><span class="row-content"
      ><strong>Заказ по ссылке менеджера</strong
      ><small
        >Откройте персональную ссылку в Telegram - заказ появится после входа.
        Ручной ввод кода пока недоступен.</small
      ></span
    >
  </div>
  <div class="section-label">Уведомления</div>
  <div class="card">
    <div class="row">
      <span class="row-content"
        ><strong>Статусы в чат бота</strong
        ><small>Настройка пока недоступна</small></span
      ><small>—</small>
    </div>
    <div class="row">
      <span class="row-content"
        ><strong>Вибрация</strong><small>Настройка пока недоступна</small></span
      ><small>—</small>
    </div>
  </div>
  <div class="section-label">Аккаунты</div>
  <ResourceState
    :loading="accountsLoading"
    :error="accountsError"
    @retry="loadAccounts"
  >
    <div v-if="accounts" class="card">
      <div v-for="a in accounts" :key="a.identityId" class="row">
        <span>{{ a.provider }}</span
        ><span>{{ a.displayName || a.username || "Аккаунт" }}</span>
      </div>
      <p v-if="!accounts.length" class="muted">
        Дополнительные аккаунты не подключены.
      </p>
    </div>
  </ResourceState>
  <button class="card row full" @click="app.open('accounts')">
    Добавить аккаунт другого мессенджера<Icon name="arrow" />
  </button>
  <button class="card row full profile-about" @click="app.open('about')">
    <span class="row-content"
      ><strong>Как мы работаем</strong
      ><small>сроки, оплата, отмена</small></span
    ><Icon name="arrow" />
  </button>
  <button
    class="text-button correction"
    :disabled="app.logoutLoading"
    @click="app.logout"
  >
    Выйти из аккаунта
  </button>
</template>
