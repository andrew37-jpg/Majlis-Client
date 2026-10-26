<script setup>
import SessionGate from "~/components/SessionGate.vue";
import OrderScreen from "~/components/screens/OrderScreen.vue";
import CheckoutScreen from "~/components/checkout/CheckoutScreen.vue";
import { useRoute } from "#imports";
import { usesOrderDetails } from "~/services/order-navigation.js";
const route = useRoute();
</script>
<template>
  <SessionGate
    ><OrderScreen
      v-if="usesOrderDetails(route.query)"
      :key="route.params.id" /><CheckoutScreen v-else :key="route.params.id"
  /></SessionGate>
</template>
