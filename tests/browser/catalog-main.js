import { createApp } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import CatalogReference from "./CatalogReference.vue";
import "~/styles/fonts.css";
import "~/styles/tokens.css";
import "~/styles/client-ui.css";
const state = Number(new URLSearchParams(location.search).get("state")) || 1;
document.documentElement.dataset.majlisUi = "client";
const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: "/:pathMatch(.*)*", component: { template: "<span/>" } }],
});
const app = createApp(CatalogReference, { state });
app.use(router);
await router.replace({
  path: "/catalog",
  query:
    state === 2
      ? { q: "Galaxy" }
      : state === 4
        ? { product: "17pro" }
        : state >= 5
          ? { view: "cart" }
          : {},
});
await router.isReady();
app.mount("#app");
