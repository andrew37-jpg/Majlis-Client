<script setup>
import { onMounted, onBeforeUnmount, watch, computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useApp } from "./stores/app.js";
import { setupTelegram, telegram } from "./integrations/telegram/index.js";
import BottomNav from "./components/layout/BottomNav.vue";
import SheetHost from "./components/sheets/SheetHost.vue";
import { scenarios, demoNames, fixtures } from "./services/mock/index.js";
const app = useApp(),
  route = useRoute(),
  router = useRouter(),
  dev = import.meta.env.DEV;
const hasNav = computed(
  () =>
    !route.path.startsWith("/orders/") && !route.path.startsWith("/result/"),
);
let cleanup;
function back() {
  if (app.sheet) window.dispatchEvent(new Event("majlis:close-sheet"));
  else if (route.path !== "/") router.back();
}
function unauthorized() {
  app.authorized = false;
  app.sheet = null;
  app.profile = null;
  app.authError = "Сессия завершена. Откройте приложение заново через бота.";
}
onMounted(() => {
  cleanup = setupTelegram(back);
  window.addEventListener("majlis:unauthorized", unauthorized);
  app.login();
});
onBeforeUnmount(() => {
  cleanup?.();
  window.removeEventListener("majlis:unauthorized", unauthorized);
});
watch(
  () => [route.path, app.sheet],
  () => {
    if (route.path !== "/" || app.sheet)
      telegram()?.isVersionAtLeast?.("6.1") && telegram()?.BackButton?.show();
    else
      telegram()?.isVersionAtLeast?.("6.1") && telegram()?.BackButton?.hide();
  },
);
function changeScenario(e) {
  app.demo(e.target.value);
  window.scrollTo(0, 0);
}
function demoRoute(e) {
  const v = e.target.value;
  if (v.startsWith("sheet:")) {
    const type = v.slice(6);
    app.open(type, { order: fixtures[2], orders: fixtures });
  } else router.push(v);
  window.scrollTo(0, 0);
}
</script>
<template>
  <div class="app-frame" :class="{ 'has-nav': hasNav }">
    <div v-if="app.isMock" class="demo-badge">Демонстрационный режим</div>
    <main v-if="app.authorized" :inert="!!app.sheet"><RouterView /></main>
    <main v-else class="auth-screen">
      <h1>MAJLIS</h1>
      <p>
        {{
          app.authLoading
            ? "Входим в аккаунт…"
            : app.authError ||
              "Откройте приложение через бота в Telegram или MAX."
        }}
      </p>
      <button v-if="!app.authLoading" class="button primary" @click="app.login">
        Повторить вход
      </button>
    </main>
    <BottomNav
      v-if="app.authorized && hasNav"
      :inert="!!app.sheet"
    /><SheetHost />
    <div v-if="app.notice" class="toast" role="status">{{ app.notice }}</div>
  </div>
  <aside v-if="dev && app.isMock" class="dev-panel">
    <details>
      <summary>Сценарии разработки</summary>
      <label
        >Главный экран<select :value="app.scenario" @change="changeScenario">
          <option v-for="s in scenarios" :key="s" :value="s">
            {{ demoNames[s] }}
          </option>
        </select></label
      ><label
        >Экран / шторка<select @change="demoRoute">
          <option value="/">Главная</option>
          <option value="/orders">Список заказов</option>
          <option v-for="o in fixtures" :key="o.id" :value="'/orders/' + o.id">
            Заказ: {{ o.statusName }}
          </option>
          <option value="/orders/not-found">Заказ не найден</option>
          <option
            v-for="s in [
              'paid',
              'failed',
              'checking',
              'bound',
              'expired',
              'missing',
            ]"
            :key="s"
            :value="'/result/' + s"
          >
            Результат: {{ s }}
          </option>
          <option
            v-for="s in [
              'payment',
              'items',
              'delivery',
              'tracking',
              'correction',
              'choose',
              'bind',
              'name',
              'accounts',
              'calendar',
              'about',
            ]"
            :key="s"
            :value="'sheet:' + s"
          >
            Шторка: {{ s }}
          </option>
          <option value="/catalog">Каталог</option>
          <option value="/manager">Менеджер</option>
          <option value="/profile">Профиль</option>
        </select></label
      >
    </details>
  </aside>
</template>
