// Complete local user journey. No HTTP API client and no production writes.
import { createApp, reactive } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHashHistory, RouterLink } from "vue-router";
import UnifiedOutcome from "./UnifiedOutcome.vue";
import UnifiedApp from "./UnifiedApp.vue";
import Home from "~/components/screens/HomeScreen.vue";
import Catalog from "~/components/screens/CatalogScreen.vue";
import Chats from "~/components/screens/ChatsScreen.vue";
import Profile from "~/components/screens/ProfileScreen.vue";
import Orders from "~/components/screens/OrdersScreen.vue";
import UnifiedCheckout from "./UnifiedCheckout.vue";
import { rows, service, general, manager } from "./unified-session.js";
import {
  basket,
  preferences,
  createLocalOrder,
  demoState,
} from "./unified-commerce.js";
import { items, accessories } from "./catalog-fixtures.js";
import "~/styles/fonts.css";
import "~/styles/tokens.css";
import "~/styles/client-ui.css";
document.documentElement.dataset.majlisUi = "client";
const router = createRouter({ history: createWebHashHistory(), routes: [] });
const catalog = {
  items,
  accessories,
  cartState: basket,
  checkout: async (cart) => router.push("/orders/" + createLocalOrder(cart)),
  contact: (p) => router.push({ path: "/chats", query: { general: "1" } }),
};
router.addRoute({ path: "/", component: Home });
router.addRoute({ path: "/result/:kind", component: UnifiedOutcome });
router.addRoute({ path: "/catalog", component: Catalog, props: { catalog } });
router.addRoute({
  path: "/chats",
  component: Chats,
  props: { generalConversation: general },
});
router.addRoute({
  path: "/profile",
  component: Profile,
  props: () => ({
    preferences,
    savePreferences: async (next) => Object.assign(preferences, next),
    hideLogout: true,
  }),
});
router.addRoute({ path: "/orders", component: Orders });
router.addRoute({
  path: "/manager",
  redirect: () => ({ path: "/chats", query: { general: "1" } }),
});
router.addRoute({ path: "/orders/:id", component: UnifiedCheckout });
router.addRoute({ path: "/:pathMatch(.*)*", redirect: "/" });
service.tracking = async () => ({ events: [], documents: [] });
service.createRequest = async () => ({ id: "local-request", status: "saved" });
for (const name of [
  "createLink",
  "acceptLink",
  "link",
  "confirmLink",
  "cancelLink",
])
  service[name] = async () => {
    throw new Error(
      "Привязка внешнего заказа недоступна в локальном прототипе.",
    );
  };
const avito = reactive({
  id: "d1000000-0000-4000-8000-000000001070",
  number: "MJL-001070",
  source: "avito",
  previewName: "iPhone 16 Pro",
  statusCode: "awaiting_confirmation",
  statusName: "Ждёт оплаты",
  paymentStatus: "unpaid",
  isCompleted: false,
  currency: "RUB",
  total: 109000,
  itemCount: 1,
  quantityCount: 1,
  expectedFrom: "2026-11-12",
  expectedTo: "2026-11-18",
  items: [
    {
      id: "iphone16",
      name: "iPhone 16 Pro",
      quantity: 1,
      unitPrice: 109000,
      lineAmount: 109000,
      imageUrl: "fixture-phone",
      attributes: { Память: "256 ГБ", Цвет: "Natural Titanium" },
    },
  ],
  delivery: {
    recipientName: "Смирнов Алексей Игоревич",
    phone: "+7 912 345-67-89",
    method: "cdek_pickup",
    pickupCode: "",
  },
  history: [],
  chatPresentation: manager,
  chatPreview: { text: "Заказ с Авито сохранён", time: "сейчас", unread: 0 },
});
rows.unshift(avito);
window.addEventListener("message", (event) => {
  if (
    event.origin === location.origin &&
    event.source === parent &&
    event.data?.type === "demo-payment"
  )
    demoState.payment = event.data.value === "failed" ? "failed" : "success";
});
const app = createApp(UnifiedApp);
app.use(createPinia());
app.use(router);
app.component("NuxtLink", RouterLink);
app.provide("test-nuxt", { $client: { service } });
await router.isReady();
app.mount("#app");

window.addEventListener("message", (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== parent ||
    event.data?.type !== "demo-route"
  )
    return;
  const target = event.data.value;
  if (
    ["/", "/result/bound", "/result/expired", "/result/notfound"].includes(
      target,
    )
  )
    router.push(target);
});
