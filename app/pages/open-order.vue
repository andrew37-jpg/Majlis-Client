<script setup lang="ts">
import { computed } from "vue";
import SplashBackdrop from "~/components/ui/SplashBackdrop.vue";
import { definePageMeta, useHead, useRoute, useRuntimeConfig } from "#imports";
import { useService } from "~/composables/useService";
import ManagerInvitationEntry from "~/components/open-order/ManagerInvitationEntry.vue";
import { telegramOrderLink } from "~/services/open-order.ts";
import InvitationDeliveryForm from "~/components/open-order/InvitationDeliveryForm.vue";

definePageMeta({ layout: false });
const route = useRoute();
const config = useRuntimeConfig();
const client = useService();
const testHandoff = String(config.public.orderDraftHandoff) === "true";
const link = computed(() => {
  const token = route.query.startapp;
  const preview = route.query.draft === "1";
  if (token === undefined && preview)
    return { kind: "draft" as const, startapp: "", href: "" };
  if (token === undefined && testHandoff && route.query.from === "manager")
    return { kind: "paste" as const };
  const result = telegramOrderLink(
    token,
    config.public.telegramClientBotUsername,
  );
  if (
    result.kind === "ready" &&
    (preview || (testHandoff && !client.invitationDelivery))
  ) {
    return {
      ...result,
      kind: "draft" as const,
      href: testHandoff ? result.href : "",
    };
  }
  return result;
});
useHead({
  title: "Данные для доставки · MAJLIS",
  htmlAttrs: { "data-majlis-public": "open-order" },
  meta: [
    { name: "referrer", content: "no-referrer" },
    { name: "robots", content: "noindex, nofollow" },
    { name: "theme-color", content: "#030616" },
  ],
});
</script>

<template>
  <main class="order-entry" aria-labelledby="order-entry-title">
    <SplashBackdrop />
    <div class="order-entry-content">
      <header class="entry-intro">
        <div class="order-entry-brand">
          <svg
            class="order-entry-mark"
            viewBox="0 0 150 160"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              fill-rule="evenodd"
              d="M75 8a67 67 0 1 0 40 121l27 15V75A67 67 0 0 0 75 8Zm0 25a42 42 0 1 1 0 84 42 42 0 0 1 0-84Z"
            />
            <circle cx="99" cy="72" r="14" fill="currentColor" /></svg
          ><span>MAJLIS</span>
        </div>
        <div class="intro-copy">
          <h1 id="order-entry-title">Данные для доставки</h1>
          <p
            v-if="link.kind === 'ready' || (link.kind === 'draft' && link.href)"
          >
            После сохранения вы&nbsp;откроете заказ в&nbsp;Telegram.
          </p>
        </div>
      </header>
      <div class="form-surface">
        <InvitationDeliveryForm
          v-if="link.kind === 'ready' || link.kind === 'draft'"
          :key="link.kind + link.startapp"
          :draft-mode="link.kind === 'draft'"
          :startapp="link.startapp"
          :telegram-href="link.href"
        />
        <ManagerInvitationEntry
          v-else-if="link.kind === 'paste'"
          :username="config.public.telegramClientBotUsername"
        />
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
    </div>
  </main>
</template>

<style>
/* Public page only; the authenticated layouts keep their existing theme. */
html[data-majlis-public="open-order"] {
  --ink: #f4f5fb;
  --secondary: #b7bdd0;
  --placeholder: #8d97ae;
  --well: #191f2c;
  --stroke: #374052;
  --blue: #3855ed;
  --focus: #a5bcff;
  --field-height: 48px;
  --field-radius: 12px;
  font: 16px/1.45 var(--font);
  color: var(--ink);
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
  align-content: center;
  justify-items: center;
  gap: 16px;
  min-height: 100vh;
  min-height: 100dvh;
  padding: max(22px, env(safe-area-inset-top))
    max(15px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom))
    max(15px, env(safe-area-inset-left));
  background: #030616;
  color: var(--ink);
}
.order-entry-content {
  position: relative;
  width: min(100%, 490px);
  box-sizing: border-box;
}
.entry-intro {
  padding: 23px 21px 20px;
}
.order-entry-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font: 630 16px/1 var(--heading);
  letter-spacing: 0.012em;
}
.order-entry-mark {
  width: 25px;
  height: 26px;
  color: #6480ff;
}
.intro-copy {
  margin-top: 23px;
}
h1 {
  margin: 0;
  font: 510 clamp(25px, 6.7vw, 33px) / 1.13 var(--heading);
  letter-spacing: -0.055em;
  text-wrap: balance;
}
.intro-copy p {
  margin: 9px 0 0;
  color: #c0c9e1;
  font-size: 14px;
  line-height: 1.45;
  max-width: 36ch;
}
.form-surface {
  min-width: 0;
  padding: 19px 21px 22px;
}
.form-surface > p {
  line-height: 1.5;
}
:deep(.order-entry-action) {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  min-height: 50px;
  padding: 12px 10px;
  margin-top: 8px;
  color: white;
  border: 1px solid #687fff77;
  border-radius: var(--field-radius);
  background: var(--blue);
  font: 550 15px/1.35 var(--font);
  text-align: center;
  text-decoration: none;
  cursor: pointer;
}
:deep(.order-entry-action svg) {
  width: 17px;
  height: 17px;
}
:deep(.order-entry-action:disabled) {
  opacity: 0.6;
  cursor: default;
}
:deep(.order-entry-action:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 3px;
}
@media (hover: hover) {
  :deep(.order-entry-action:hover:enabled),
  :deep(a.order-entry-action:hover) {
    background: #455fee;
  }
}
.order-entry-hint {
  color: var(--secondary);
}
@media (min-width: 800px) {
  .order-entry {
    padding: 40px;
    gap: 20px;
  }
  .order-entry-content {
    width: min(100%, 898px);
    display: grid;
    grid-template-columns: 0.92fr 1.08fr;
  }
  .entry-intro {
    padding: 36px 32px;
  }
  .order-entry-brand {
    font-size: 20px;
  }
  .order-entry-mark {
    width: 30px;
    height: 31px;
  }
  .intro-copy {
    margin-top: 53px;
  }
  h1 {
    max-width: 12ch;
    font-size: clamp(30px, 3vw, 39px);
    line-height: 1.12;
  }
  .intro-copy p {
    margin-top: 14px;
    font-size: 16px;
    max-width: 26ch;
  }
  .form-surface {
    padding: 34px;
  }
}
@media (max-width: 350px) {
  .entry-intro,
  .form-surface {
    padding-inline: 17px;
  }
}
</style>
