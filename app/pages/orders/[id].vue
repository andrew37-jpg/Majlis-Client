<script setup lang="ts">
import SessionGate from "~/components/SessionGate.vue";
import OrderScreen from "~/components/screens/OrderScreen.vue";
import CheckoutScreen from "~/components/checkout/CheckoutScreen.vue";
import { useRoute, useRouter } from "#imports";
import { orderLocation, usesOrderDetails } from "~/services/order-navigation.ts";
import { useApp } from "~/stores/app";
import type { Order } from "~/types/domain";

const route = useRoute();
const router = useRouter();
const app = useApp();
let entry: { order: Order; session: number } | undefined;

async function openEntryDetails(order: Order) {
  const target = orderLocation(order.id, "details", typeof route.query.from === "string" ? route.query.from : undefined);
  entry = { order, session: app.sessionVersion };
  try {
    await router.replace(target);
  } finally {
    if (router.currentRoute.value.fullPath !== router.resolve(target).fullPath) entry = undefined;
  }
}

function takeEntryOrder(id: string) {
  const saved = entry;
  entry = undefined;
  if (saved?.session === app.sessionVersion && saved.order.id === id) return saved.order;
}
</script>
<template>
  <SessionGate>
    <OrderScreen
      v-if="usesOrderDetails(route.query)"
      :key="String(route.params.id)"
      :take-entry-order="takeEntryOrder"
    />
    <CheckoutScreen v-else :key="String(route.params.id)" :open-entry-details="openEntryDetails" />
  </SessionGate>
</template>
