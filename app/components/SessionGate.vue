<script setup lang="ts">
import LoadingSplash from "./LoadingSplash.vue";
import { useApp } from '~/stores/app.ts';
import { useService } from "~/composables/useService";
const app = useApp();
const { sdkUnavailable } = useService();
function retry() {
  if (sdkUnavailable) window.location.reload();
  else void app.login();
}
</script>
<template>
  <template v-if="app.authorized"><slot :key="app.sessionVersion" /></template>
  <LoadingSplash v-else-if="app.authLoading" />
  <section v-else class="auth-screen">
    <h1>MAJLIS</h1>
    <h2 v-if="app.configError || app.authStatus === 503">Вход временно недоступен</h2>
    <h2 v-else-if="app.authStatus === 403">Нет доступа</h2>
    <p :role="app.authLoading ? 'status' : 'alert'">{{ app.authLoading ? 'Входим в аккаунт…' : app.authError || (app.isBrowser ? 'Войдите через Telegram.' : 'Откройте приложение через бота в Telegram или MAX.') }}</p>
    <button v-if="!app.authLoading && app.isBrowser && !app.configError && (app.authStatus === 401 || app.browserAuthNotice)" :disabled="app.logoutLoading" class="button primary" @click="app.startBrowserLogin">{{ app.browserAuthNotice ? 'Повторить вход через Telegram' : 'Войти через Telegram' }}</button>
    <button v-else-if="!app.authLoading" :disabled="app.logoutLoading" class="button primary" @click="retry">Попробовать снова</button>
  </section>
</template>
