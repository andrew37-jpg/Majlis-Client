<script setup lang="ts">
import { ref, nextTick, onMounted, onBeforeUnmount, watch, computed } from "vue";
import { useRoute, useRouter } from "#imports";
import { useApp } from "~/stores/app.ts";
import { setupTelegram, telegram } from "~/integrations/telegram/index.ts";
import AppHeader from "~/components/layout/AppHeader.vue";
import { rememberPosition } from "~/services/navigation-context.ts";
import BottomNav from "~/components/layout/BottomNav.vue";
import SheetHost from "~/components/sheets/SheetHost.vue";
import { interfaceTheme } from "~/services/interface-theme.ts";
import { usesOrderDetails } from "~/services/order-navigation.ts";
const app = useApp(),
  route = useRoute(),
  router = useRouter();
const motionSurface = ref<HTMLElement | null>(null);
let routeAnimation: Animation | undefined, motionGeneration = 0;
const motionKey = () => [route.path, route.query.product || "", route.query.view || "", route.query.order || "", route.query.general || ""].join("|");
watch(motionKey, async (next, previous) => {
  const generation = ++motionGeneration;
  routeAnimation?.cancel();
  await nextTick();
  if (generation !== motionGeneration || !motionSurface.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof motionSurface.value.animate !== "function") return;
  const nested = (key: string) => key.split("|").slice(1).some(Boolean) || /^\/(orders|result)\//.test(key);
  const entering = nested(next), leaving = !!previous && nested(previous) && !entering;
  const tabs = ["/", "/catalog", "/chats", "/profile"];
  const nextIndex = tabs.indexOf(next.split("|")[0] || "");
  const previousIndex = tabs.indexOf(previous?.split("|")[0] || "");
  const tabChange = !entering && !leaving && nextIndex >= 0 && previousIndex >= 0;
  const direction = tabChange ? Math.sign(nextIndex - previousIndex) : leaving ? -1 : 1;
  const distance = tabChange ? 7 : 16;
  // Animate only the arriving surface; no duplicate live screens or API requests.
  const animation = motionSurface.value.animate([
    { opacity: tabChange ? 0.96 : 0.92, transform: `translateX(${direction * distance}px)` },
    { opacity: 1, transform: "translateX(0)" }
  ], { duration: tabChange ? 190 : 250, easing: "cubic-bezier(.28,.12,.24,1)" });
  routeAnimation = animation;
  animation.onfinish = () => {
    animation.cancel();
    if (routeAnimation === animation) routeAnimation = undefined;
  };
});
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
let cleanup: (() => void) | undefined, removeGuard: (() => void) | undefined;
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
  ++motionGeneration;
  routeAnimation?.cancel();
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
      telegram()?.isVersionAtLeast?.("6.1") && telegram()?.BackButton?.show?.();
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
      <div ref="motionSurface" class="motion-surface"><slot /></div>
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
/* Catalog uses the edge-to-edge checkout layout, but still has fixed navigation. */
.has-nav main.checkout-main {
  padding-bottom: calc(
    var(--nav-height, 62px) + 58px +
    max(var(--safe-bottom, 0px), env(safe-area-inset-bottom, 0px))
  );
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

<style src="~/styles/motion.css"></style>
