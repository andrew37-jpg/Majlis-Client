<script setup>
import { useRouter } from "#imports";
import Icon from "~/components/ui/Icon.vue";
const router = useRouter();
</script>
<template>
  <section class="result">
    <span class="result-icon"><Icon name="link" /></span>
    <h1>Ссылка недоступна</h1>
    <p>
      Результат операции по этому адресу не подтверждён сервером. Откройте заказ
      из списка.
    </p>
    <button class="button primary" @click="router.push('/orders')">
      К заказам
    </button>
    <button class="button" @click="router.push('/')">На главную</button>
  </section>
</template>
