<script setup>
import { activeOrders } from "~/services/active-orders.js";
import { ref, computed, onMounted, onScopeDispose } from "vue";
import { useHaptics } from "~/stores/haptics.js";
import { useApp } from "~/stores/app.js";
import { useService } from "~/composables/useService.js";
const { service } = useService();
const props = defineProps({
  referenceDate: String,
  preferences: Object,
  savePreferences: Function,
  hideLogout: Boolean,
});
const haptics = useHaptics();
function toggleHaptics() {
  try { haptics.toggle(); } catch (e) { app.notify(e.message); }
}
const settings = ref({ ...props.preferences });
async function togglePreference(key) {
  if (!props.savePreferences) return;
  const next = { ...settings.value, [key]: !settings.value[key] };
  try {
    await props.savePreferences(next);
    settings.value = next;
  } catch (e) {
    app.notify(e.message);
  }
}

import { useResource } from "~/composables/useResource.js";
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { receivedOrders, receivedDate } from "~/services/received-orders.js";
import { useRouter } from "#imports";
import { calendarDate, money } from "~/services/adapters/order.js";
import { orderLocation } from "~/services/order-navigation.js";
import Icon from "~/components/ui/Icon.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
const app = useApp(),
  month = ref(
    app.views.profile?.month ||
      (props.referenceDate ? Date.parse(props.referenceDate) : Date.now()),
  );
const router = useRouter(),
  profileSession = app.sessionVersion;
onScopeDispose(() => {
  if (app.authorized && app.sessionVersion === profileSession)
    app.views.profile = { month: month.value };
});
const receivedPages = ref(1);
const completed = useResource((signal) =>
  receivedOrders(service, signal, receivedPages.value),
);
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
  activeOrders(service, signal),
);
onMounted(() => {
  completed.load();
  loadProfile();
  loadSummary();
  loadDeliveries();
});
const orderCountLabel = computed(() => {
  const value = summary.value?.total,
    n = Number(value);
  if (value == null || !Number.isSafeInteger(n) || n < 0) return "";
  const forms = {
    one: "заказ",
    few: "заказа",
    many: "заказов",
    other: "заказов",
  };
  return `${value} ${forms[new Intl.PluralRules("ru").select(n)]}`;
});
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
      length: skip + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
    },
    (_, i) => {
      const v = new Date(d.getFullYear(), d.getMonth(), i - skip + 1);
      const iso = `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
      return {
        n: v.getDate(),
        iso,
        current: v.getMonth() === d.getMonth(),
        today:
          v.toDateString() ===
          new Date(props.referenceDate || Date.now()).toDateString(),
        delivery: deliveries.value?.items.some(
          (o) =>
            calendarDate(o.expectedFrom) &&
            (!o.expectedTo ||
              (calendarDate(o.expectedTo) && o.expectedTo >= o.expectedFrom)) &&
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
  <section class="profile-screen">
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
            ><template v-if="orderCountLabel">{{ orderCountLabel }} · </template
            >ID {{ profileData.user?.providerUserId ?? "—" }}</small
          ></span
        >
      </div>
    </ResourceState>
    <ResourceState
      v-if="summaryLoading || summaryError"
      :loading="summaryLoading"
      :error="summaryError"
      @retry="loadSummary"
    >
    </ResourceState>
    <div class="section-label">Календарь доставок</div>
    <ResourceState
      :loading="deliveryLoading"
      :error="deliveryError"
      @retry="loadDeliveries"
    >
      <template v-if="deliveries">
        <div class="card calendar">
          <div class="calendar-heading">
            <h3>{{ title }}</h3>
            <small>доставки</small>
            <button
              class="text-button"
              aria-label="Предыдущий месяц"
              @click="shift(-1)"
            >
              ‹
            </button>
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
              :class="{
                muted: !d.current,
                delivery: d.delivery,
                today: d.today,
              }"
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
          <small class="calendar-legend"
            ><i aria-hidden="true" /> сегодня<span
              v-if="days.some((d) => d.delivery)"
            >
              · выделены ожидаемые доставки</span
            ></small
          >
          <p v-if="deliveries.hasMore !== false" class="muted">
            Показаны даты первых 100 активных заказов.
          </p>
        </div>
        <button
          class="button calendar-export"
          @click="app.open('calendar', { orders: deliveries.items })"
        >
          <Icon name="calendar" />Добавить даты в календарь телефона
        </button>
      </template>
    </ResourceState>
    <div class="section-label">Полученные заказы</div>
    <ResourceState
      :loading="completed.loading.value"
      :error="completed.error.value"
      @retry="completed.load()"
    >
      <button
        v-for="order in completed.data.value?.items || []"
        :key="order.id"
        class="card row full profile-received"
        @click="router.push(orderLocation(order.id, 'details', 'profile'))"
      >
        <ProductThumb
          :name="order.items?.[0]?.name || order.previewName"
          :image-url="order.items?.[0]?.imageUrl"
        />
        <span class="row-content"
          ><strong>{{
            order.items?.[0]?.name || order.previewName || order.number
          }}</strong>
          <small
            >Получен {{ receivedDate(order.delivery.deliveredAt) }} ·
            {{ money(order.total, order.currency) }}</small
          >
        </span>
      </button>
      <p
        v-if="completed.data.value && !completed.data.value.items.length"
        class="profile-empty muted"
      >
        Пока нет полученных заказов
      </p>
      <button
        v-if="completed.data.value?.hasMore"
        class="text-button accent"
        @click="
          receivedPages++;
          completed.load();
        "
      >
        Показать ещё
      </button>
    </ResourceState>
    <div class="section-label">Заказы</div>
    <button class="card row full profile-bind" @click="app.open('bind')">
      <span class="thumb"><Icon name="link" /></span>
      <span class="row-content"
        ><strong>Привязать заказ по коду</strong
        ><small>код из ссылки менеджера</small></span
      >
      <Icon name="arrow" />
    </button>
    <div class="section-label">Уведомления</div>
    <div class="card profile-settings">
      <div class="row">
        <span class="row-content"
          ><strong>Статусы в чат бота</strong
          ><small>{{
            savePreferences
              ? "оплата, этапы, срок, трек, отмена"
              : "Настройка пока недоступна"
          }}</small></span
        >
        <button
          v-if="savePreferences"
          class="switch"
          :class="{ on: settings.statuses }"
          role="switch"
          aria-label="Статусы в чат бота"
          :aria-checked="settings.statuses"
          @click="togglePreference('statuses')"
        /><button
          v-else
          type="button"
          class="switch unavailable-switch"
          aria-label="Статусы в чат бота: узнать о доступности"
          @click="app.notify('Сохранение этой настройки пока не подключено. Значение не изменено.')"
        />
      </div>
      <div class="row">
        <span class="row-content"><strong>Вибрация</strong><small>{{ haptics.description }}</small></span>
        <button type="button" class="switch" :class="{ on: haptics.enabled }"
          role="switch" aria-label="Вибрация" :aria-checked="haptics.enabled"
          :disabled="!haptics.supported" @click="toggleHaptics" />
      </div>
    </div>
    <div class="section-label">О сервисе</div>
    <button type="button" class="card row full profile-about" @click="app.open('about')">
      <span class="row-content">
        <strong>Как мы работаем</strong>
        <small>сроки, оплата, отмена</small>
      </span>
      <Icon name="arrow" />
    </button>
    <button
      v-if="!hideLogout"
      class="text-button correction"
      :disabled="app.logoutLoading"
      @click="app.logout"
    >
      Выйти из аккаунта
    </button>
  </section>
</template>

<style scoped>
.profile-about {
  width: 100%;
  text-align: left;
  min-height: 76px;
  padding: 16px 20px;
}
.profile-about > svg { flex-shrink: 0; color: #858894; }

.profile-settings {
  padding: 0 15px;
}
.profile-settings .row {
  padding: 13px 0 !important;
  min-height: 64px;
}
.profile-screen .profile-settings .switch {
  width: 42px;
  height: 26px;
  min-height: 0;
  padding: 0;
  border: 0;
  box-sizing: border-box;
  flex: 0 0 42px;
  align-self: center;
  margin-left: auto;
  cursor: pointer;
}
.profile-screen .profile-settings .switch::after {
  width: 20px;
  height: 20px;
  top: 3px;
  left: 3px;
}
.profile-screen .profile-settings .switch.on::after {
  transform: translateX(16px);
}
.profile-screen .profile-settings .switch::before {
  content: "";
  position: absolute;
  inset: -9px -1px;
}
.profile-settings .switch:focus-visible {
  outline: 2px solid #aeb8ff;
  outline-offset: 4px;
}
.profile-screen .calendar {
  padding-top: 12px;
  padding-bottom: 10px;
}
.profile-screen .calendar-grid {
  margin-bottom: 8px;
}
.calendar-heading button {
  opacity: 1;
  width: 44px !important;
  min-height: 44px;
  flex-shrink: 0;
  padding: 0;
}
</style>
