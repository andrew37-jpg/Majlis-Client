import { paymentReferenceFixture } from "../fixtures/payment-reference.js";
import ReferenceOutcome from "./ReferenceOutcome.vue";
import { adaptOrder } from "~/services/adapters/order.js";
import { useApp } from "~/stores/app.js";
import { orderReferenceFixture } from "../fixtures/order-reference.js";
import { homeReferenceFixture } from "../fixtures/home-reference.js";
// Isolated test application. Never imported by Nuxt, never calls a real server.
import { createApp, h, ref, watch } from "vue";
import { createPinia } from "pinia";
import {
  createRouter,
  createWebHistory,
  RouterView,
  RouterLink,
} from "vue-router";
import Layout from "~/layouts/default.vue";
import Home from "~/pages/index.vue";
import Orders from "~/pages/orders/index.vue";
import Order from "~/pages/orders/[id].vue";
import Profile from "~/pages/profile.vue";
import Manager from "~/pages/manager.vue";
import Catalog from "~/pages/catalog.vue";
import Chats from "~/pages/chats.vue";
import Result from "~/components/ResultScreen.vue";
import routerOptions from "~/router.options.js";
import { createHttp } from "~/services/api/http.js";
import { createApi } from "~/services/api/client.js";
import "~/styles/fonts.css";
import "~/styles/tokens.css";
// Browser-only regression proof. Production never imports this entry point.
const styleProof = new URL(location.href).searchParams.get("styles");
await import("~/styles/client-ui.css");
const visual = new URL(location.href).searchParams.has("visual");
const scenario = new URL(location.href).searchParams.get("case") || "data";
const homeFixture =
  homeReferenceFixture(scenario) ||
  orderReferenceFixture(scenario) ||
  paymentReferenceFixture(scenario);
const referenceImages = import.meta.glob("../fixtures/order-reference/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const calls = ref(0),
  paymentPosts = ref(0),
  openedLinks = ref(0);
const requestAttempts = ref([]);
const id = "a1000000-0000-4000-8000-000000000001";
const dto = {
  id,
  number: "TEST-ONLY",
  previewName: "Тестовый ответ API",
  statusName: "Статус из API",
  paymentStatus: "unknown-code",
  isCompleted: false,
  currency: "RUB",
  total: null,
  itemCount: 1,
  quantityCount: 1,
  expectedFrom: null,
  expectedTo: null,
  items: [
    { id, name: "Позиция тестового ответа", quantity: 1, lineAmount: null },
  ],
  history: [],
  delivery: null,
};
if (
  scenario.startsWith("payment") ||
  scenario.startsWith("flow") ||
  scenario.startsWith("cdek")
)
  Object.assign(dto, {
    revision: "1",
    statusCode: "awaiting_confirmation",
    clientConfirmedAt: null,
    payment: null,
    subtotal: "1200",
    total: "1200",
    deliveryAmount: "200",
    paid: "0",
    refunded: "0",
    netPaid: "0",
    delivery: { recipientName: "Тестовый получатель", city: "Тестовый город" },
    items: [
      {
        id,
        name: "Тестовая позиция для проверки оплаты",
        quantity: 1,
        lineAmount: "1200",
      },
    ],
  });
if (scenario.startsWith("flow")) dto.requiresDeliverySelection = true;
if (scenario.startsWith("cdek"))
  Object.assign(dto, {
    requiresDeliverySelection: false,
    delivery: {
      recipientName: "Тестовый получатель",
      method: "cdek_pickup",
      pickupCode: "MSK93",
      city: null,
      address: null,
      pickupName: null,
    },
  });
if (scenario === "cdek-confirmed")
  Object.assign(dto, {
    statusCode: "awaiting_payment",
    clientConfirmedAt: "2026-10-23T08:00:00Z",
  });
if (scenario === "cdek-paid")
  dto.payment = {
    confirmedAt: "2026-10-23T08:00:00Z",
    amount: "1400",
    currency: "RUB",
    status: "paid",
  };
if (scenario.startsWith("audit"))
  Object.assign(dto, {
    revision: "1",
    statusCode: "awaiting_confirmation",
    statusName: "Ждёт оплаты",
    total: "109000",
    subtotal: "109000",
    currency: "RUB",
    requiresDeliverySelection: false,
    clientConfirmedAt: null,
    payment: null,
    expectedFrom: "2026-11-12",
    expectedTo: "2026-11-18",
    delivery: {
      recipientName: "Длинное имя получателя для проверки переноса текста",
      phone: "+7 900 000-00-00",
      method: "cdek_pickup",
      pickupCode: "MSK93",
    },
    items: [
      {
        id,
        name: "iPhone 16 Pro",
        quantity: 1,
        lineAmount: "109000",
        attributes: { Память: "256 ГБ", Цвет: "Natural Titanium" },
      },
    ],
    history: [
      {
        id,
        statusName: "Заказ создан",
        clientMessage: "Ожидаем оплату",
        createdAt: "2026-10-25T08:00:00Z",
      },
    ],
    schedule: [
      {
        stage: 1,
        name: "Выкуп товара",
        expectedFrom: "2026-10-26",
        expectedTo: "2026-10-28",
      },
      {
        stage: 2,
        name: "Доставка",
        expectedFrom: "2026-11-12",
        expectedTo: "2026-11-18",
      },
    ],
  });
if (scenario === "audit-paid" || scenario === "audit-paid-summary")
  Object.assign(dto, {
    statusCode: "confirmed",
    paymentStatus: "paid",
    statusName: "Оплачено",
    payment: {
      confirmedAt: "2026-10-25T09:00:00Z",
      amount: "109000",
      currency: "RUB",
    },
  });
if (scenario === "audit-paid" || scenario === "audit-paid-summary") {
  dto.paid = dto.total;
  dto.netPaid = dto.total;
  dto.refunded = "0";
  dto.clientConfirmedAt = "2026-10-25T09:00:00Z";
  dto.history = [
    {
      id,
      statusName: "Оплата получена",
      clientMessage: "Оплата подтверждена",
      createdAt: "2026-10-25T09:00:00Z",
    },
  ];
}
if (scenario === "audit-address-selected") {
  dto.requiresDeliverySelection = true;
  dto.delivery = {
    recipientName: "Тестовый получатель",
    phone: "+79000000000",
    deliveryType: "cdek_pickup",
    address: "Адрес, сохранённый менеджером",
    city: "Москва",
  };
}
if (scenario === "audit-no-pvz") {
  dto.requiresDeliverySelection = true;
  dto.delivery = {
    recipientName: "Тестовый получатель",
    phone: "+79000000000",
  };
}
if (scenario === "audit-pending")
  Object.assign(dto, {
    statusCode: "awaiting_payment",
    clientConfirmedAt: "2026-10-25T09:00:00Z",
    payment: {
      id,
      status: "pending",
      amount: dto.total,
      currency: "RUB",
      checkoutUrl: "https://checkout.example.test/test-only",
      expiresAt: "2020-01-01T00:00:00Z",
      confirmedAt: null,
      requiresReview: false,
      failureCode: null,
    },
  });
if (scenario === "audit-paid-summary") {
  dto.payment = null;
  dto.paid = "109000";
  dto.items = [];
}
const chatRows = [
  {
    id,
    orderId: id,
    sequence: "1",
    authorRole: "manager",
    authorName: "Тестовый менеджер",
    text: "Тестовое сообщение менеджера",
    createdAt: "2026-10-23T08:00:00Z",
    status: "sent",
  },
];
if (scenario === "chat-long") {
  chatRows.splice(
    0,
    chatRows.length,
    ...Array.from({ length: 120 }, (_, i) => ({
      ...chatRows[0],
      id: `a1000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      sequence: String(i + 1),
      text: `Сообщение длинной переписки ${i + 1}`,
    })),
  );
}
let readSequence = "0";
const json = (v, status = 200, headers = {}) =>
  new Response(JSON.stringify(v), { status, headers });
let paymentReadFailed = false;
const fetcher = async (url, opts) => {
  calls.value++;
  if (homeFixture && url.includes("/reference-image/")) {
    const name = url.split("/").at(-1);
    const response = await fetch(
      referenceImages["../fixtures/order-reference/" + name + ".png"],
    );
    return new Response(await response.blob(), {
      headers: { "Content-Type": "image/png" },
    });
  }

  await new Promise((resolve, reject) => {
    const t = setTimeout(resolve, 100);
    opts.signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
  if (url.includes("/auth/client/"))
    return json({
      accessToken: "isolated-test",
      expiresAt: "2099-01-01",
      orderId: scenario.startsWith("flow-link") ? id : null,
    });
  if (url.endsWith("/profile") && homeFixture) return json(homeFixture.profile);
  if (url.endsWith("/summary") && homeFixture) return json(homeFixture.summary);
  if (url.includes("/orders?") && homeFixture) {
    const scope = new URL(url).searchParams.get("scope");
    const items = homeFixture.orders.filter((o) =>
      scope === "active"
        ? !o.isCompleted
        : scope === "completed"
          ? o.isCompleted
          : true,
    );
    return json(items, 200, {
      "X-Total-Count": String(items.length),
      "X-Has-More": "false",
    });
  }
  if (homeFixture && homeFixture.orders.some((o) => url.endsWith("/" + o.id)))
    return json(homeFixture.orders.find((o) => url.endsWith("/" + o.id)));
  if (url.endsWith("/profile"))
    return json({
      user: { id, displayName: null, providerUserId: null },
      accounts: [],
    });
  if (scenario === "network") throw new TypeError("test network");
  if (/^\d{3}$/.test(scenario)) return json({}, Number(scenario));
  if (url.endsWith("/logout")) return new Response(null, { status: 204 });
  if (url.endsWith("/summary") && scenario === "profile-summary-error")
    return json({}, 503);
  if (url.endsWith("/summary"))
    return json({
      total: scenario === "empty" ? 0 : 1,
      active: scenario === "empty" ? 0 : 1,
      completed: 0,
    });
  if (url.endsWith("/accounts") || url.endsWith("/order-statuses"))
    return json([]);
  if (url.includes("/orders?")) {
    const scope = new URL(url).searchParams.get("scope");
    const empty =
      scenario === "empty" ||
      (scope === "completed" && !dto.isCompleted) ||
      (scope === "active" && dto.isCompleted);
    return json(empty ? [] : [dto], 200, {
      "X-Total-Count": empty ? "0" : "1",
      "X-Has-More": "false",
    });
  }
  if (url.includes("/shipping/cdek/pickup-points/")) {
    if (scenario === "cdek-404") return json({}, 404);
    if (scenario === "cdek-503") return json({}, 503);
    return json({
      code: "MSK93",
      city: "Москва",
      address: "ул. Тестовая, 1",
      addressFull: "Москва, ул. Тестовая, 1",
      workTime: "10:00–20:00",
    });
  }
  if (url.endsWith("/delivery") && opts.method === "PUT") {
    const body = JSON.parse(opts.body);
    dto.requiresDeliverySelection = false;
    dto.revision = "2";
    dto.delivery = {
      recipientName: "Тестовый получатель",
      method: body.method,
      pickupCode: body.pickupCode || null,
      city: body.method === "ivanovo_office" ? "Иваново" : null,
      address: body.method === "ivanovo_office" ? "Офис MAJLIS" : null,
    };
    return json(dto);
  }
  if (url.includes("/chat/messages") && opts.method === "POST") {
    const m = {
      ...chatRows[0],
      id: "b1000000-0000-4000-8000-000000000002",
      sequence: "2",
      authorRole: "client",
      authorName: "Тестовый клиент",
      text: JSON.parse(opts.body).text,
    };
    chatRows.push(m);
    return json(m, 201);
  }
  if (url.includes("/chat/messages?")) {
    const after = new URL(url).searchParams.get("after");
    const remaining = chatRows.filter(
      (m) => BigInt(m.sequence) > BigInt(after),
    );
    const page = remaining.slice(0, 50);
    return json({
      items: page,
      nextAfter: page.at(-1)?.sequence || after,
      hasMore: remaining.length > page.length,
      unreadCount: readSequence === "0" ? 1 : 0,
      lastReadSequence: readSequence,
      canSend: scenario !== "flow-closed",
    });
  }
  if (url.endsWith("/chat/read")) {
    readSequence = JSON.parse(opts.body).throughSequence;
    return json({ lastReadSequence: readSequence, unreadCount: 0 });
  }
  if (url.endsWith("/tracking"))
    return json({ available: false, carrier: null, number: null, url: null });
  if (url.includes("/requests?")) return json([]);
  if (url.endsWith("/requests") && opts.method === "POST") {
    requestAttempts.value.push({
      key: opts.headers["Idempotency-Key"],
      body: opts.body,
    });
    if (scenario === "correction-retry" && requestAttempts.value.length === 1)
      throw new TypeError("isolated lost response");
  }
  if (
    url.endsWith("/requests") &&
    opts.method === "POST" &&
    scenario === "audit-question-error"
  )
    return json({}, 503);
  if (url.endsWith("/requests") && opts.method === "POST")
    return json(
      {
        id,
        orderId: id,
        status: "open",
        message: JSON.parse(opts.body).message,
      },
      201,
    );
  if (
    (url.endsWith("/confirm") || url.endsWith("/payment")) &&
    opts.method === "POST"
  ) {
    paymentPosts.value++;
    if (scenario.startsWith("payment-ref-")) {
      const o = homeFixture.orders[0];
      o.revision = String(Number(o.revision) + 1);
      o.statusCode = "awaiting_payment";
      o.clientConfirmedAt = "2026-10-26T10:00:00Z";
      o.payment = {
        status: "pending",
        amount: o.total,
        currency: o.currency,
        checkoutUrl: "https://checkout.example.test/reference-only",
        expiresAt: "2099-01-01",
      };
      return json(o);
    }
    if (scenario === "audit-error") return json({}, 503);
    if (scenario === "payment-conflict") return json({}, 409);
    Object.assign(dto, {
      revision: "2",
      statusCode: "awaiting_payment",
      clientConfirmedAt: "2026-10-22T00:00:00Z",
      payment: {
        status: scenario === "payment-creating" ? "creating" : "pending",
        amount: dto.total,
        currency: "RUB",
        requiresReview: scenario === "payment-review",
        checkoutUrl: "https://checkout.example.test/test-only",
        expiresAt: "2099-01-01",
      },
    });
    // Test the documented immediate server confirmation without a bank redirect.
    if (
      ["audit-server-paid", "audit-server-paid-read-error"].includes(scenario)
    ) {
      Object.assign(dto, {
        statusCode: "confirmed",
        paymentStatus: "paid",
        paid: dto.total,
      });
      dto.payment = {
        status: "succeeded",
        amount: dto.total,
        currency: dto.currency,
        confirmedAt: "2026-10-26T00:00:00Z",
        checkoutUrl: null,
      };
    }
    if (scenario === "audit-provider-rejected")
      dto.payment = {
        id,
        status: "failed",
        failureCode: "provider_rejected",
        amount: dto.total,
        currency: dto.currency,
        checkoutUrl: null,
        expiresAt: null,
        confirmedAt: null,
        requiresReview: false,
      };
    return json(dto);
  }
  if (
    url.endsWith("/" + id) &&
    scenario === "audit-server-paid-read-error" &&
    paymentPosts.value > 0 &&
    !paymentReadFailed
  ) {
    paymentReadFailed = true;
    return json({}, 503);
  }
  if (url.endsWith("/" + id) && scenario === "profile-received-error")
    return json({}, 503);
  if (url.endsWith("/" + id)) return json(dto);
  return json({}, 404);
};
if (scenario.startsWith("profile-received")) {
  Object.assign(dto, {
    isCompleted: true,
    total: 109000,
    delivery: { deliveredAt: "2026-10-15T12:00:00Z" },
  });
}
if (scenario.startsWith("payment-ref-"))
  window.addEventListener("message", (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== window.parent ||
      event.data?.type !== "reference-bank"
    )
      return;
    const o = homeFixture.orders[0];
    if (event.data.kind === "paid") {
      o.paymentStatus = "paid";
      o.paid = o.total;
      o.statusCode = "confirmed";
      o.payment = {
        ...o.payment,
        status: "succeeded",
        confirmedAt: new Date().toISOString(),
        checkoutUrl: null,
      };
    } else {
      o.paymentStatus = "unpaid";
      o.payment = {
        ...o.payment,
        status: "failed",
        failureCode: "provider_rejected",
        checkoutUrl: null,
      };
    }
    document.dispatchEvent(new Event("visibilitychange"));
  });
window.Telegram = {
  WebApp: {
    ...(scenario === "profile-received-native"
      ? {
          isVersionAtLeast: () => true,
          safeAreaInset: { top: 44 },
          contentSafeAreaInset: { top: 56 },
        }
      : {}),
    initData: "isolated=signed-test-only",
    openLink: () => {
      openedLinks.value++;
    },
  },
};
const http = createHttp({
  baseUrl: "https://test-only.invalid",
  fetcher,
  onUnauthorized: () => window.dispatchEvent(new Event("majlis:unauthorized")),
});
const router = createRouter({
  ...routerOptions,
  history: createWebHistory(),
  routes: [
    { path: "/", component: Home },
    { path: "/orders", component: Orders },
    { path: "/orders/:id", component: Order },
    { path: "/profile", component: Profile },
    { path: "/result/reference", component: ReferenceOutcome },
    { path: "/manager", component: Manager },
    { path: "/catalog", component: Catalog },
    { path: "/chats", component: Chats },
    { path: "/:pathMatch(.*)*", component: Result },
  ],
});
// Keep isolated fixture selection in copied deep links and after a browser reload.
// This guard is test-only; it is never imported by the Nuxt application.
router.beforeEach((to) => {
  if (!to.query.case || (visual && to.query.visual == null))
    return {
      path: to.path,
      hash: to.hash,
      query: {
        ...to.query,
        case: scenario,
        ...(visual ? { visual: "1" } : {}),
      },
    };
});
const app = createApp({
  setup() {
    const fixtureStore = useApp();
    watch(
      () => fixtureStore.authorized,
      (authorized) => {
        if (authorized && /^payment-ref-[678]$/.test(scenario))
          fixtureStore.open(
            {
              "payment-ref-6": "payment",
              "payment-ref-7": "items",
              "payment-ref-8": "correction",
            }[scenario],
            { order: adaptOrder(homeFixture.orders[0]) },
          );
        if (authorized && scenario === "order-ref-4")
          fixtureStore.views["order:" + id] = { items: true };
      },
      { flush: "sync" },
    );
    return () =>
      h("div", [
        scenario.startsWith("payment-ref-")
          ? h(
              "style",
              {},
              "* {animation:none!important;transition:none!important;}",
            )
          : null,
        h(
          "aside",
          {
            "data-testid": "test-mode-banner",
            role: "note",
            style: homeFixture
              ? "display:none"
              : "position:relative;z-index:10000;background:#ffd866;color:#15151d;padding:7px 12px;text-align:center;font:600 12px sans-serif",
          },
          "ТЕСТОВЫЙ РЕЖИМ · данные fixtures · реальный API не вызывается",
        ),
        scenario.startsWith("correction")
          ? h(
              "output",
              { "data-testid": "request-proof" },
              JSON.stringify({
                attempts: requestAttempts.value.length,
                sameKeyAndBody:
                  requestAttempts.value.length > 1 &&
                  requestAttempts.value.every(
                    (r) =>
                      r.key === requestAttempts.value[0].key &&
                      r.body === requestAttempts.value[0].body,
                  ),
                lastBody: requestAttempts.value.at(-1)?.body || null,
              }),
            )
          : null,
        !visual
          ? h(
              "aside",
              {
                style:
                  "position:relative;z-index:1000;background:#fff;color:#111;padding:8px;font:12px sans-serif",
              },
              [
                "Изолированный тест API · запросов: " +
                  calls.value +
                  " · платежных POST: " +
                  paymentPosts.value +
                  " · открытий: " +
                  openedLinks.value +
                  " ",
                scenario.startsWith("audit")
                  ? h(
                      "button",
                      {
                        onClick: () => {
                          dto.payment = {
                            ...dto.payment,
                            confirmedAt: "2026-10-25T09:00:00Z",
                            amount: dto.total,
                            currency: "RUB",
                          };
                          dto.statusCode = "confirmed";
                          dto.paymentStatus = "paid";
                          dto.statusName = "Оплачено";
                        },
                      },
                      "Подтвердить тестовую оплату",
                    )
                  : null,
                h(
                  "select",
                  {
                    "aria-label": "Тестовый ответ",
                    value: scenario,
                    onChange: (e) => {
                      location.href =
                        location.pathname + "?case=" + e.target.value;
                    },
                  },
                  ["data", "empty", "network", "401", "403", "404", "500"].map(
                    (v) => h("option", { value: v }, v),
                  ),
                ),
              ],
            )
          : null,
        h(Layout, null, { default: () => h(RouterView) }),
      ]);
  },
});
app.provide("test-nuxt", {
  $client: { configError: "", service: createApi(http) },
});
app.use(createPinia());
app.use(router);
app.component("NuxtLink", RouterLink);
app.mount("#app");
