<script setup>
import { computed, reactive } from "vue";
import { useRoute, useRouter } from "#imports";
import AvitoCheckout from "~/components/checkout/AvitoCheckout.vue";
import Order from "~/components/screens/OrderScreen.vue";
import { rows, manager } from "./unified-session.js";
import OrderOutcome from "~/components/orders/OrderOutcome.vue";
import { basket, demoState } from "./unified-commerce.js";
import { experience as base } from "./unified-experience.js";
const route = useRoute(),
  router = useRouter();
const order = computed(() => rows.find((o) => o.id === route.params.id));
const experience = reactive({
  ...base,
  sourceLabel:
    order.value?.source === "avito" ? "Заказ с Авито" : "Заказ из каталога",
  showProductLink: false,
  recipientShort: order.value?.delivery?.recipientName || "Алексей",
  productImage: order.value?.items[0]?.imageUrl,
  priceLabel: "28 октября",
  accessories: order.value?.source === "avito" ? base.accessories : [],
  manager: { name: "Анна", description: "Локальный демонстрационный чат" },
});
const actions = {
  accessory: async (a, add) => {
    if (add && !order.value.items.some((i) => i.id === a.id))
      order.value.items.push({
        id: a.id,
        name: a.name,
        quantity: 1,
        lineAmount: a.price,
        unitPrice: a.price,
      });
    else if (!add)
      order.value.items = order.value.items.filter((i) => i.id !== a.id);
    order.value.total = order.value.items.reduce(
      (s, i) => s + Number(i.lineAmount),
      0,
    );
    order.value.itemCount = order.value.items.length;
  },
  recipient: async (data) => {
    Object.assign(order.value.delivery, data);
    experience.recipientShort = data.recipientName;
  },
  pickup: async (point) => {
    Object.assign(order.value.delivery, {
      pickupCode: point.code,
      address: point.address,
      pickupName: "СДЭК · " + point.address,
    });
  },
  payment: async () => {
    const target = order.value;
    if (target.paymentStatus === "paid") return;
    target.demoStatus = "checking";
    await new Promise((resolve) => setTimeout(resolve, 900));
    if (demoState.payment === "failed") {
      target.demoStatus = "failed";
      target.payment = { failureCode: "provider_rejected" };
      return;
    }
    target.paymentStatus = "paid";
    target.statusCode = "purchased";
    target.statusName = "Выкуп";
    target.clientConfirmedAt = new Date().toISOString();
    target.history.push({
      id: "paid-" + target.id,
      createdAt: new Date().toISOString(),
      statusName: "Оплата получена",
      clientMessage: "Тестовая оплата подтверждена локально",
    });
    target.demoStatus = "success";
    if (target.localBasket) basket.items = [];
  },
  share: async () => {
    throw new Error(
      "В этом локальном прототипе внешняя отправка ссылок отключена.",
    );
  },
};
function chat() {
  router.push({ path: "/chats", query: { order: order.value.id } });
}
</script>
<template>
  <template v-if="order"
    ><Order
      v-if="
        $route.query.details === '1' ||
        (order.paymentStatus === 'paid' && order.demoStatus !== 'success')
      " /><OrderOutcome
      v-else-if="order.demoStatus === 'failed'"
      kind="failed"
      :order="order"
      @retry="order.demoStatus = ''"
      @back="order.demoStatus = ''"
      @manager="chat" /><template v-else
      ><button
        v-if="!order.demoStatus"
        class="back text-button unified-checkout-back"
        @click="router.push(order.localBasket ? '/catalog?view=cart' : '/')"
      >
        ‹ Назад</button
      ><AvitoCheckout
        :key="order.id"
        :order="order"
        :experience="experience"
        :actions="actions"
        :status="order.demoStatus || 'checkout'"
        @manager="chat"
        @done="
          order.demoStatus = '';
          router.push({
            path: '/orders/' + order.id,
            query: { details: '1', from: 'home' },
          });
        " /></template
  ></template>
  <div v-else class="card state">
    <h1>Заказ не найден</h1>
    <button @click="router.push('/')">На главную</button>
  </div>
</template>
