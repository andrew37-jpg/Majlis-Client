<script setup lang="ts">
import { computed, onMounted } from "vue";
import SplashBackdrop from "~/components/ui/SplashBackdrop.vue";
import { definePageMeta, useHead, useRoute, useRuntimeConfig } from "#imports";
import {
  telegramOrderLink,
  redirectToTelegramOnce,
} from "~/services/open-order.ts";

definePageMeta({ layout: false });
const route = useRoute();
const config = useRuntimeConfig();
const link = computed(() =>
  telegramOrderLink(
    route.query.startapp,
    config.public.telegramClientBotUsername,
  ),
);
useHead({
  title: "Ваш заказ в MAJLIS",
  htmlAttrs: { "data-majlis-public": "open-order" },
  meta: [
    { name: "referrer", content: "no-referrer" },
    { name: "robots", content: "noindex, nofollow" },
    { name: "theme-color", content: "#030616" },
  ],
});
onMounted(() => {
  if (link.value.kind === "ready")
    redirectToTelegramOnce(link.value.href, window.history, window.location);
});
</script>

<template>
  <main class="order-entry" aria-labelledby="order-entry-title">
    <SplashBackdrop />
    <div class="order-entry-content">
      <div class="order-entry-brand" aria-label="MAJLIS">
        <svg class="order-entry-mark" viewBox="0 0 150 160" aria-hidden="true">
          <path
            fill="currentColor"
            fill-rule="evenodd"
            d="M75 8a67 67 0 1 0 40 121l27 15V75A67 67 0 0 0 75 8Zm0 25a42 42 0 1 1 0 84 42 42 0 0 1 0-84Z"
          />
          <circle cx="99" cy="72" r="14" fill="currentColor" />
        </svg>
        <span>MAJLIS</span>
      </div>
      <h1 id="order-entry-title">Ваш заказ в MAJLIS</h1>
      <template v-if="link.kind === 'ready'">
        <p class="order-entry-description">
          Перейдите в Telegram, чтобы открыть свой заказ
        </p>
        <a
          class="order-entry-action"
          :href="link.href"
          rel="noreferrer"
          referrerpolicy="no-referrer"
        >
          <svg
            class="order-entry-telegram"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M21.8 3.3a.9.9 0 0 0-.9-.1L2.7 10.3c-.9.4-.9.9-.2 1.1l4.7 1.5 10.9-6.8c.5-.3.9-.1.6.2L9.9 14l-.3 4.7c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.6c.9.5 1.5.2 1.7-.8l2.9-13.9c.3-1.1-.1-1.6-.5-1.6Z"
            />
          </svg>
          Открыть в Telegram
        </a>
        <p class="order-entry-hint">
          Если Telegram не открылся автоматически, нажмите кнопку
        </p>
      </template>
      <template v-else-if="link.kind === 'invalid'">
        <p class="order-entry-error" role="alert">Некорректная ссылка</p>
        <p class="order-entry-hint">
          Откройте полную персональную ссылку из переписки с менеджером.
        </p>
      </template>
      <template v-else>
        <p class="order-entry-error" role="alert">
          Переход в Telegram временно недоступен
        </p>
        <p class="order-entry-hint">
          Пожалуйста, сообщите об этом менеджеру в переписке на Авито.
        </p>
      </template>
    </div>
  </main>
</template>

<style>
/* Public page only; the authenticated layouts keep their existing theme. */
html[data-majlis-public="open-order"] {
  color-scheme: dark;
  background: #030616;
}
html[data-majlis-public="open-order"] body {
  margin: 0;
  background: #030616;
}
</style>

<style scoped>
.order-entry {
  box-sizing: border-box;
  position: relative;
  isolation: isolate;
  display: grid;
  place-items: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: max(32px, env(safe-area-inset-top))
    max(24px, env(safe-area-inset-right)) max(32px, env(safe-area-inset-bottom))
    max(24px, env(safe-area-inset-left));
  background: #030616;
  color: #f6f7ff;
  font-family: var(--font);
  text-align: center;
}
.order-entry-content {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 440px;
  min-width: 0;
}
.order-entry-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-bottom: 48px;
  font-family: var(--heading);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: 0.03em;
}
.order-entry-mark {
  width: 48px;
  height: 51px;
  flex: 0 0 auto;
  color: #293bff;
}
.order-entry-telegram {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
}
h1 {
  margin: 0 0 16px;
  font-size: clamp(28px, 5vw, 36px);
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: break-word;
}
p {
  margin: 0;
  line-height: 1.5;
}
.order-entry-description {
  color: #b3bfdf;
  font-size: 17px;
}
.order-entry-action {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 58px;
  margin-top: 32px;
  padding: 16px 24px;
  border-radius: 16px;
  border: 1px solid #ffffff24;
  background: linear-gradient(135deg, #3c50ff, #293bff);
  box-shadow:
    0 10px 36px #293bff24,
    inset 0 1px 0 #ffffff14;
  transition:
    background 160ms ease,
    box-shadow 160ms ease;
  color: #fff;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
  text-decoration: none;
}
.order-entry-action:hover {
  background: #4053ff;
  box-shadow:
    0 10px 40px #293bff40,
    inset 0 1px 0 #ffffff20;
}
.order-entry-action:focus-visible {
  outline: 3px solid #c1ccff;
  outline-offset: 4px;
}
.order-entry-hint {
  margin-top: 20px;
  color: #94a1c4;
  font-size: 14px;
}
.order-entry-error {
  margin-top: 24px;
  font-size: 18px;
  font-weight: 500;
}
@media (max-height: 500px) {
  .order-entry-brand {
    margin-bottom: 24px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .order-entry-action {
    transition: none;
  }
}
</style>
