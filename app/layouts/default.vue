<script setup>
import { onMounted, onBeforeUnmount, watch, computed } from "vue";
import { useRoute, useRouter } from "#imports";
import { useApp } from "~/stores/app.js";
import { setupTelegram, telegram } from "~/integrations/telegram/index.js";
import BottomNav from "~/components/layout/BottomNav.vue";
import SheetHost from "~/components/sheets/SheetHost.vue";
const app = useApp(),
  route = useRoute(),
  router = useRouter();
const hasNav = computed(
  () =>
    !route.path.startsWith("/orders/") && !route.path.startsWith("/result/"),
);
const checkoutLayout = computed(() => /^\/orders\/[^/]+$/.test(route.path) && route.query.details !== "1");
let cleanup;
function back() {
  const event = new Event("majlis:checkout-back", { cancelable: true });
  if (!window.dispatchEvent(event)) return;
  if (app.sheet) window.dispatchEvent(new Event("majlis:close-sheet"));
  else if (route.path !== "/") router.back();
}
function unauthorized() {
  app.unauthorized();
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
</script>
<template>
  <div class="app-frame" :class="{ 'has-nav': hasNav }">
    <main :class="{ 'checkout-main': checkoutLayout }" :inert="!!app.sheet"><slot /></main>
    <BottomNav v-if="hasNav" :inert="!!app.sheet" />
    <SheetHost v-if="app.authorized" :key="app.sessionVersion" />
    <div v-if="app.notice" class="toast" role="status">{{ app.notice }}</div>
  </div>
</template>

<style scoped>
main.checkout-main { padding: 0; }
</style>
