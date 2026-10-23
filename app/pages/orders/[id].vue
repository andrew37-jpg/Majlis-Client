<script setup>
import SessionGate from "~/components/SessionGate.vue";
import OrderScreen from "~/components/screens/OrderScreen.vue";
import CheckoutScreen from "~/components/checkout/CheckoutScreen.vue";
import { useRoute } from "#imports";
const route = useRoute();
</script>
<template>
  <SessionGate
    ><OrderScreen v-if="route.query.details === '1'" /><CheckoutScreen
      v-else
      :key="route.params.id"
  /></SessionGate>
</template>
