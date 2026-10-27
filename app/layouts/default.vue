<script setup>
import { onMounted, onBeforeUnmount, watch, computed } from "vue";
import { useRoute, useRouter } from "#imports";
import { useApp } from "~/stores/app.js";
import { setupTelegram, telegram } from "~/integrations/telegram/index.js";
import AppHeader from "~/components/layout/AppHeader.vue";
import { rememberPosition } from "~/services/navigation-context.js";
import BottomNav from "~/components/layout/BottomNav.vue";
import SheetHost from "~/components/sheets/SheetHost.vue";
import { interfaceTheme } from "~/services/interface-theme.js";
import { usesOrderDetails } from "~/services/order-navigation.js";
const app = useApp(),
  route = useRoute(),
  router = useRouter();
const hasNav = computed(
  () =>
    app.authorized &&
    !route.path.startsWith("/orders/") &&
    !route.path.startsWith("/result/") &&
    !(route.path === "/catalog" && (route.query.product || route.query.view)) &&
    !(route.path === "/chats" && (route.query.order || route.query.general)),
);
const checkoutLayout = computed(
  () => /^\/orders\/[^/]+$/.test(route.path) && !usesOrderDetails(route.query),
);
const nativeChrome = computed(
  () =>
    !!telegram()?.initData &&
    typeof telegram()?.isVersionAtLeast === "function",
);
// Scope at document root also covers BottomSheet's Teleport to body.
// Synchronous updates prevent a frame with the previous route's theme.
const stopTheme = watch(
  () => interfaceTheme(route.path),
  (theme) => {
    if (typeof document !== "undefined")
      document.documentElement.dataset.majlisUi = theme;
  },
  { immediate: true, flush: "sync" },
);
let cleanup, removeGuard;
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
  removeGuard = router.beforeEach((_to, from) => {
    rememberPosition(from.fullPath, { top: window.scrollY });
  });
  window.addEventListener("majlis:unauthorized", unauthorized);
  app.login();
});
onBeforeUnmount(() => {
  stopTheme();
  if (typeof document !== "undefined")
    delete document.documentElement.dataset.majlisUi;
  cleanup?.();
  removeGuard?.();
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
  <div
    class="app-frame"
    :class="{
      'has-nav': hasNav,
      'has-native-chrome': nativeChrome,
      'has-conversation':
        route.path === '/chats' && !!(route.query.order || route.query.general),
    }"
  >
    <AppHeader v-if="!nativeChrome" :inert="!!app.sheet" />
    <main
      :class="{
        'checkout-main': checkoutLayout || route.path === '/catalog',
        'app-sheet-depth': !!app.sheet,
      }"
      :inert="!!app.sheet"
    >
      <slot />
    </main>
    <BottomNav v-if="hasNav" :inert="!!app.sheet" />
    <SheetHost v-if="app.authorized" :key="app.sessionVersion" />
    <div v-if="app.notice" class="toast" role="status">{{ app.notice }}</div>
  </div>
</template>

<style scoped>
main.checkout-main {
  padding: 0;
}
main {
  transition:
    transform 250ms cubic-bezier(0.2, 0.8, 0.2, 1),
    filter 250ms cubic-bezier(0.2, 0.8, 0.2, 1);
  transform-origin: center 30%;
}
main.app-sheet-depth {
  transform: scale(0.96);
  filter: brightness(0.6);
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  main {
    transition: none;
  }
}
</style>
