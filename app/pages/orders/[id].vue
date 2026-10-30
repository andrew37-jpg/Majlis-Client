<script setup lang="ts">
import SessionGate from "~/components/SessionGate.vue";
import OrderScreen from "~/components/screens/OrderScreen.vue";
import CheckoutScreen from "~/components/checkout/CheckoutScreen.vue";
import { useRoute } from "#imports";
import { usesOrderDetails } from "~/services/order-navigation.ts";
const route = useRoute();
</script>
<template>
  <SessionGate
    ><OrderScreen
      v-if="usesOrderDetails(route.query)"
      :key="String(route.params.id)" /><CheckoutScreen v-else :key="String(route.params.id)"
  /></SessionGate>
</template>
