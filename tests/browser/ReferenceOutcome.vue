<script setup>
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import OrderOutcome from "~/components/orders/OrderOutcome.vue";
import { paymentReferenceFixture } from "../fixtures/payment-reference.js";
const route = useRoute(),
  router = useRouter(),
  notifications = ref(true);
const index = Number(String(route.query.case).split("-").at(-1));
const order = paymentReferenceFixture(String(route.query.case)).orders[0];
const kind =
  { 3: "bound", 4: "expired", 5: "notfound" }[index] || "unavailable";
</script>
<template>
  <OrderOutcome
    :kind="kind"
    :order="order"
    @manager="router.push('/manager')"
    @home="router.push('/')"
  />
</template>
