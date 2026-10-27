<script setup>
import { computed, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { useApp } from "~/stores/app.js";
import AppHeader from "~/components/layout/AppHeader.vue";
import BottomNav from "~/components/layout/BottomNav.vue";
import SheetHost from "~/components/sheets/SheetHost.vue";
const route = useRoute(),
  router = useRouter(),
  app = useApp();
app.authorized = true;
app.profile = { user: { displayName: "Алексей", providerUserId: "77700099" } };
const nav = computed(
  () =>
    ["/", "/catalog", "/profile", "/chats"].includes(route.path) &&
    !(route.path === "/catalog" && (route.query.product || route.query.view)) &&
    !(route.path === "/chats" && (route.query.order || route.query.general)),
);
watch(
  () => route.fullPath,
  () => {
    app.sheet = null;
    window.scrollTo(0, 0);
  },
);
</script>
<template>
  <div
    class="app-frame unified-app"
    :class="{
      'has-nav': nav,
      'has-conversation':
        route.path === '/chats' && !!(route.query.order || route.query.general),
    }"
  >
    <AppHeader :inert="!!app.sheet" />
    <main
      :inert="!!app.sheet"
      :class="{
        'unified-catalog': route.path === '/catalog',
        'checkout-main':
          route.path.startsWith('/orders/') && route.query.details !== '1',
      }"
    >
      <RouterView v-slot="{ Component }"
        ><KeepAlive include="CatalogScreen"
          ><component :is="Component" /></KeepAlive
      ></RouterView>
    </main>
    <BottomNav v-if="nav" :inert="!!app.sheet" /><SheetHost />
    <div v-if="app.notice" class="toast" role="status">{{ app.notice }}</div>
  </div>
</template>
<style>
.unified-app main.unified-catalog,
.unified-app main.checkout-main {
  padding: 0;
}
.unified-app .commerce-list {
  padding-bottom: 110px;
}
.unified-app .commerce {
  padding-top: 0;
}
.unified-app .client-chrome {
  padding-bottom: 8px;
}
.unified-app .bottom-nav {
  z-index: 20;
}
</style>
<style>
.unified-checkout-back {
  margin: 0 16px 8px;
}
main:has(.avito:not([data-avito-view="checkout"])) > .unified-checkout-back {
  display: none;
}
</style>
