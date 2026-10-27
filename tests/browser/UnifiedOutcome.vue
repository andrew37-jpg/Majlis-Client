<script setup>
import { useRoute, useRouter } from "#imports";
import OrderOutcome from "~/components/orders/OrderOutcome.vue";
const route = useRoute(),
  router = useRouter();
</script>
<template>
  <OrderOutcome
    :kind="route.params.kind"
    :order="{ number: 'MJL-001033' }"
    @home="router.push('/')"
    @manager="router.push('/chats?general=1')"
  />
</template>
