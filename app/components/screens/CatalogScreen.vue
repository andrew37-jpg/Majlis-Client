<script setup>
import { useRouter } from "#imports";
const router = useRouter();
</script>
<template>
  <h1 class="page-title">Каталог</h1>
  <div class="card state">
    <p>Каталог пока недоступен. Сервис каталога ещё не подключён.</p>
  </div>
  <button class="button primary" @click="router.push('/manager')">
    Связаться с менеджером
  </button>
</template>
