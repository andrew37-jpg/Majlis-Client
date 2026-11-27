<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed } from "vue";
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
let routeAnimation: Animation | undefined;
let motionPreference: MediaQueryList | undefined;
const tabPaths = ["/", "/catalog", "/chats", "/profile"];
const motionKey = () => [route.path, route.query.product || "", route.query.view || "", route.query.order || "", route.query.general || ""].join("|");
function tabIndex(key: string) {
  const [path, ...detail] = key.split("|");
  return detail.some(Boolean) ? -1 : tabPaths.indexOf(path ?? "");
}
function stopRouteMotion() {
  routeAnimation?.cancel();
  routeAnimation = undefined;
}
function onMotionPreferenceChange() {
  if (motionPreference?.matches) stopRouteMotion();
}
watch(motionKey, (next, previous) => {
  const surface = motionSurface.value;
  if (!surface?.animate || motionPreference?.matches) return;

  const from = tabIndex(previous), to = tabIndex(next);
  const betweenTabs = from >= 0 && to >= 0;
  const direction = betweenTabs ? Math.sign(to - from) : to >= 0 ? -1 : 1;
  let transform = `translateX(${direction * (betweenTabs ? 18 : 26)}px)`;
  let opacity = betweenTabs ? "0.93" : "0.91";

  if (routeAnimation?.playState === "running") {
    // A second tap keeps the current visual position instead of replaying the entrance.
    const current = getComputedStyle(surface);
    transform = current.transform;
    opacity = current.opacity;
  }
  stopRouteMotion();
  const animation = surface.animate(
    [{ transform, opacity }, { transform: "translateX(0)", opacity: 1 }],
    { duration: betweenTabs ? 290 : 320, easing: "cubic-bezier(.28,.12,.20,1)" },
  );
  routeAnimation = animation;
  animation.onfinish = () => {
    if (routeAnimation === animation) stopRouteMotion();
  };
}, { flush: "post" });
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
  motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  motionPreference.addEventListener("change", onMotionPreferenceChange);
  cleanup = setupTelegram(back);
  removeGuard = router.beforeEach((_to, from) => {
    rememberPosition(from.fullPath, { top: window.scrollY });
  });
  window.addEventListener("majlis:unauthorized", unauthorized);
  app.login();
});
onBeforeUnmount(() => {
  motionPreference?.removeEventListener("change", onMotionPreferenceChange);
  stopRouteMotion();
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
  overflow-x: clip;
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

<style>
/* The supplied reference fades to the same blue-black as the page surface.
   Blend the asset's opaque bottom into that surface without changing other routes. */
html[data-majlis-ui="client"] .app-frame:has(.order-detail) {
  background-image:
    linear-gradient(180deg, transparent 480px, #040509 640px),
    url("/design/background.png");
  background-size:
    100% 100%,
    100% auto;
  background-repeat: no-repeat;
}

body:has([data-sheet-variant="reference"]) main.app-sheet-depth {
  transform: none;
  filter: none;
}
</style>
<style lang="scss" src="~/styles/motion.scss"></style>
