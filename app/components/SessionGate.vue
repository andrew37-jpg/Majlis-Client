<script setup>
import { useApp } from "~/stores/app.js";
const app = useApp();
</script>
<template>
  <template v-if="app.authorized"><slot :key="app.sessionVersion" /></template>
  <section v-else class="auth-screen">
    <h1>MAJLIS</h1>
    <h2 v-if="app.configError">Сервис пока недоступен</h2><h2 v-else-if="app.authStatus === 403">Нет доступа</h2>
    <p :role="app.authLoading ? 'status' : 'alert'">{{ app.authLoading ? "Входим в аккаунт…" : app.authError || "Откройте приложение через бота в Telegram или MAX." }}</p>
    <button v-if="!app.authLoading" :disabled="app.logoutLoading" class="button primary" @click="app.login">Попробовать снова</button>
  </section>
</template>
