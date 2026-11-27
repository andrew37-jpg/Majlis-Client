<script setup lang="ts">
import { supplyOnDay } from "~/services/order-dates.ts";
import UserAvatar from "~/components/ui/UserAvatar.vue";
import ProfileSettings from "~/components/profile/ProfileSettings.vue";
import DeliveryCalendar from "~/components/profile/DeliveryCalendar.vue";
import UiActionRow from "~/components/ui/UiActionRow.vue";
import type { PropType } from "vue";
import { errorInfo } from "~/utils/errors";
import { activeOrders } from "~/services/active-orders.ts";
import { ref, computed, onMounted, onScopeDispose } from "vue";
import { useHaptics } from "~/stores/haptics.ts";
import { useApp } from "~/stores/app.ts";
import { useService } from "~/composables/useService.ts";
const { service } = useService();
const props = defineProps({
  referenceDate: String,
  preferences: Object as PropType<Record<string,boolean>>,
  savePreferences: Function as PropType<(settings: Record<string,boolean>) => Promise<unknown>>,
  hideLogout: Boolean,
});
const haptics = useHaptics();
function toggleHaptics() {
  try { haptics.toggle(); } catch (e) { app.notify(errorInfo(e).message); }
}
const settings = ref({ ...props.preferences });
async function togglePreference(key: string) {
  if (!props.savePreferences) return;
  const next = { ...settings.value, [key]: !settings.value[key] };
  try {
    await props.savePreferences(next);
    settings.value = next;
  } catch (e) {
    app.notify(errorInfo(e).message);
  }
}

import { useReceivedOrders } from "~/composables/useReceivedOrders";
import { useResource } from "~/composables/useResource.ts";
import ProductThumb from "~/components/orders/ProductThumb.vue";
import { receivedDate } from "~/services/received-orders.ts";
import { useRouter } from "#imports";
import { money, orderThumbnailItem } from "~/services/adapters/order.ts";
import { orderLocation } from "~/services/order-navigation.ts";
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
const completed = useReceivedOrders(service, app.tabViews.received);
const profileSlot = app.tabViews.profile;
const {
  error: profileError,
  loading: profileLoading,
  revalidate: loadProfile,
  refreshError: staleProfile,
} = useResource((signal) => service.profile(signal), profileSlot);
const {
  data: summary,
  error: summaryError,
  loading: summaryLoading,
  revalidate: loadSummary,
  refreshError: staleSummary,
} = useResource((signal) => service.summary(signal), app.tabViews.summary);
const {
  data: deliveries,
  error: deliveryError,
  loading: deliveryLoading,
  revalidate: loadDeliveries,
  refreshError: staleCalendar,
} = useResource((signal) =>
  activeOrders(service, signal), app.tabViews.calendar,
);
onMounted(() => {
  completed.enter();
  if (!profileSlot.fromLogin) loadProfile();
  profileSlot.fromLogin = false;
  loadSummary();
  loadDeliveries();
});
const staleProfileTab = computed(() => staleProfile.value || staleSummary.value || staleCalendar.value || completed.refreshError.value);
function retrySnapshot() {
  if (staleProfile.value) void loadProfile();
  if (staleSummary.value) void loadSummary();
  if (staleCalendar.value) void loadDeliveries();
  if (completed.refreshError.value) void completed.retry();
}
const orderCountLabel = computed(() => {
  const value = summary.value?.total,
    n = Number(value);
  if (value == null || !Number.isSafeInteger(n) || n < 0) return "";
  const forms: Partial<Record<Intl.LDMLPluralRule,string>> = {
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
        delivery: deliveries.value?.items.some(o => supplyOnDay(o, iso)),
      };
    },
  );
});
function shift(n: number) {
  const d = new Date(month.value);
  month.value = new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
}
function openDeliveryDay(iso: string) { app.open('day', { date: iso, orders: deliveries.value?.items.filter(o => supplyOnDay(o, iso)) || [] }); }
</script>
<template>
  <section class="profile-screen">
    <h1 class="page-title">Профиль</h1>
    <p v-if="staleProfileTab" class="muted" role="status">Не удалось обновить данные профиля. <button class="text-button" @click="retrySnapshot">Повторить</button></p>
    <ResourceState
      :loading="profileLoading"
      :error="profileError"
      @retry="loadProfile"
    >
      <div v-if="app.profile" class="identity profile-identity">
        <UserAvatar :name="app.profile.user?.displayName"
          :user-id="app.profile.user?.providerUserId" :user-provider="app.profile.user?.provider" />
        <span
          >{{ app.profile.user?.displayName || "Имя не указано"
          }}<small
            ><template v-if="orderCountLabel">{{ orderCountLabel }} · </template
            >ID {{ app.profile.user?.providerUserId ?? "—" }}</small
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
    <ResourceState
      :loading="deliveryLoading"
      :error="deliveryError"
      @retry="loadDeliveries"
    >
      <template v-if="deliveries">
        <DeliveryCalendar :title="title" :days="days" :has-more="deliveries.hasMore" @shift="shift" @select="openDeliveryDay" />
      </template>
    </ResourceState>
    <div class="section-label split"><span>Полученные заказы</span>
      <button v-if="completed.data.value" class="text-button" :disabled="completed.refreshing.value || completed.loading.value" aria-label="Обновить полученные заказы" @click="completed.load()">Обновить</button>
    </div>
    <ResourceState
      :loading="completed.loading.value"
      :error="completed.error.value"
      @retry="completed.retry()"
    >
      <button
        v-for="order in completed.data.value?.items || []"
        :key="order.id"
        class="card row full profile-received"
        @click="router.push(orderLocation(order.id, 'details', 'profile'))"
      >
        <ProductThumb
          :name="orderThumbnailItem(order)?.name || order.previewName"
          :image-url="orderThumbnailItem(order)?.imageUrl"
        />
        <span class="row-content"
          ><strong>{{
            order.items?.[0]?.name || order.previewName || order.number
          }}</strong>
          <small
            >Получен {{ receivedDate(order.delivery?.deliveredAt) }} ·
            {{ money(order.total, order.currency) }}</small
          >
        </span>
      </button>
      <p
        v-if="completed.data.value && !completed.data.value.items.length && !completed.data.value.hasMore"
        class="profile-empty muted"
      >
        Пока нет полученных заказов
      </p>
      <button
        v-if="completed.data.value?.hasMore"
        class="text-button accent"
        :disabled="completed.refreshing.value"
        @click="completed.load(true)"
      >
        Показать ещё
      </button>
    </ResourceState>
    <div class="section-label">Заказы</div>
    <template v-if="app.widgetsEnabled">
      <button class="button" :disabled="app.widgetsBusy" @click="app.syncWidgets()">{{ app.widgetsBusy ? "Обновляем карточки…" : "Обновить карточки в Telegram" }}</button>
      <p v-if="app.widgetsNotice" class="muted" role="status">{{ app.widgetsNotice }}</p>
    </template>
    <UiActionRow class="card row full profile-bind" @click="app.open('bind')">
      <span class="thumb"><Icon name="link" /></span>
      <span class="row-content"
        ><strong>Привязать заказ по коду</strong
        ><small>код из ссылки менеджера</small></span
      >
      <Icon name="arrow" />
    </UiActionRow>
    <div class="section-label">Уведомления</div>
    <ProfileSettings :available="!!savePreferences" :statuses="settings.statuses" :haptics="haptics" @statuses="togglePreference('statuses')" @haptics="toggleHaptics" @unavailable="app.notify('Сохранение этой настройки пока не подключено. Значение не изменено.')" />
    <div class="section-label">О сервисе</div>
    <UiActionRow type="button" class="card row full profile-about" @click="app.open('about')">
      <span class="row-content">
        <strong>Как мы работаем</strong>
        <small>сроки, оплата, отмена</small>
      </span>
      <Icon name="arrow" />
    </UiActionRow>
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

<style scoped lang="scss" src="../profile/profile.scss"></style>
