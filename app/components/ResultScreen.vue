<script setup lang="ts">
import { useRouter } from "#imports";
import OrderOutcome from "~/components/orders/OrderOutcome.vue";
const router = useRouter();
</script>
<template>
  <OrderOutcome
    kind="unavailable"
    @manager="router.push('/manager')"
    @home="router.push('/')"
  />
</template>
