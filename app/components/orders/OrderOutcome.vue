<script setup lang="ts">
import type { Order } from "~/types/domain";
import type { PropType } from "vue";
import { computed } from "vue";
import Icon from "~/components/ui/Icon.vue";
import { money } from "~/services/adapters/order.ts";
const props = defineProps({
  kind: { type: String, default: "unavailable" },
  order: Object as PropType<Order | null>,
  notifications: { type: Boolean, default: true },
  canToggleNotifications: Boolean,
});
const emit = defineEmits<{
  open: [];
  retry: [];
  manager: [];
  home: [];
  back: [];
  notifications: [value: boolean];
}>();
const content = computed(
  () =>
    ({
      success: { icon: "check", lines: ["Оплата", "получена"] },
      failed: { icon: "alert", lines: ["Оплата", "не прошла"] },
      bound: { icon: "lock", lines: ["Заказ уже", "привязан"] },
      expired: { icon: "link", lines: ["Ссылка", "не", "действует"] },
      notfound: { icon: "link", lines: ["Ссылка", "не найдена"] },
      unavailable: { icon: "link", lines: ["Ссылка", "недоступна"] },
    })[props.kind] || { icon: "link", lines: ["Ссылка", "недоступна"] },
);
</script>
<template>
  <section class="order-outcome" :class="'outcome-' + kind">
    <button v-if="kind === 'failed'" class="outcome-back" @click="emit('back')">
      <Icon name="arrow" />Назад
    </button>
    <span class="outcome-symbol" :class="{ white: kind === 'success' }"
      ><Icon :name="content.icon"
    /></span>
    <h1>
      <span v-for="line in content.lines" :key="line">{{ line }}</span>
    </h1>
    <p v-if="kind === 'success'" class="outcome-copy">
      {{
        money(
          order?.payment?.amount ?? order?.paid,
          order?.payment?.currency || order?.currency,
        )
      }}
      · заказ {{ order?.number }}. Оплата подтверждена. Следите за этапами
      заказа в приложении.
    </p>
    <p v-else-if="kind === 'failed'" class="outcome-copy">
      <template v-if="order?.payment?.failureCode === 'provider_rejected'"
        >Банк отклонил платёж.</template
      ><template v-else>Платёж не завершён.</template> Заказ
      {{ order?.number }} сохранён, оплату можно повторить. Если не получается,
      напишите менеджеру.
    </p>
    <p v-else-if="kind === 'bound'" class="outcome-copy">
      Заказ {{ order?.number }} открыт в другом аккаунте Telegram. Чужие заказы
      не показываем. Если это ваш заказ, менеджер перепривяжет его.
    </p>
    <p v-else-if="kind === 'expired'" class="outcome-copy">
      Заказ {{ order?.number }} отменён, оплатить его по этой ссылке нельзя.
      Если это ошибка, напишите менеджеру.
    </p>
    <p v-else-if="kind === 'notfound'" class="outcome-copy">
      Проверьте, что ссылка скопирована полностью, или попросите менеджера
      прислать её ещё раз.
    </p>
    <p v-else class="outcome-copy">
      Результат операции по этому адресу не подтверждён сервером. Откройте заказ
      из списка или напишите менеджеру.
    </p>
    <template v-if="kind === 'success'">
      <div class="outcome-notifications">
        <span class="outcome-chat"><Icon name="chat" /></span>
        <div>
          <strong>Присылать статусы в бот?</strong
          ><small>одно сообщение на каждый новый этап</small>
        </div>
        <button
          class="outcome-switch"
          role="switch"
          aria-label="Присылать статусы в бот"
          :aria-checked="notifications"
          :disabled="!canToggleNotifications"
          @click="emit('notifications', !notifications)"
        >
          <span />
        </button>
      </div>
      <p v-if="!canToggleNotifications" class="outcome-unavailable">
        Настройка уведомлений пока недоступна.
      </p>
      <div class="outcome-bottom">
        <button class="outcome-button primary" @click="emit('open')">
          Открыть заказ
        </button>
      </div>
    </template>
    <template v-else-if="kind === 'failed'">
      <button class="outcome-button" @click="emit('manager')">
        <Icon name="chat" />Написать менеджеру
      </button>
      <div class="outcome-bottom">
        <button class="outcome-button primary" @click="emit('retry')">
          Повторить оплату
        </button>
      </div>
    </template>
    <div v-else class="outcome-links">
      <button class="outcome-button primary" @click="emit('manager')">
        <Icon name="chat" />Написать менеджеру</button
      ><button class="outcome-button" @click="emit('home')">На главную</button>
    </div>
  </section>
</template>
<style scoped>
/* Document spacing belongs to the outcome view, not the shared dialog. */
:global(main:has(> .order-outcome)) {
  padding-top: 0;
}
:global(main > .order-outcome) {
  margin-inline: -6px;
}

.order-outcome {
  padding: 46px 2px 110px;
  font-family: var(--font);
  color: white;
  min-width: 0;
}
.outcome-back {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 0;
  margin: -43px 0 59px;
  color: #b9c2e3;
  font-size: 16px;
}
.outcome-back svg {
  transform: rotate(180deg);
  width: 16px;
  height: 16px;
}
.outcome-symbol {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: #ffffff1a;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 4px 21px;
}
.outcome-symbol svg {
  width: 24px;
  height: 24px;
  stroke-width: 1.6;
}
.outcome-symbol.white {
  background: white;
  color: #101320;
}
.order-outcome h1 {
  font: 500 clamp(34px, 12.31vw, 53px) / 0.98 var(--heading);
  letter-spacing: -0.065em;
  margin: 0 4px 16px;
}
.order-outcome h1 span {
  display: block;
}
.order-outcome .outcome-copy {
  font: 400 14px/1.43 var(--font);
  color: #b8bfd7;
  margin: 0 4px 22px;
}
.outcome-button {
  width: 100%;
  border: 0;
  border-top: 1px solid #ffffff20;
  border-radius: 28px;
  background: #0d1020b3;
  color: #fff;
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  min-height: 50px;
  padding: 12px 14px;
  font: 500 16px/1.25 var(--font);
}
.outcome-button svg {
  width: 18px;
  height: 18px;
}
.outcome-button.primary {
  color: #10131f;
  background: white;
  font-weight: 600;
  border: 0;
  min-height: 54px;
}
.outcome-links {
  display: grid;
  gap: 8px;
  margin: 0 -2px;
}
.outcome-bottom {
  position: fixed;
  z-index: 21;
  bottom: calc(34px + max(var(--safe-bottom), env(safe-area-inset-bottom)));
  left: 50%;
  transform: translateX(-50%);
  width: calc(100% - 24px);
  max-width: 406px;
}
.outcome-notifications {
  display: flex;
  gap: 12px;
  align-items: center;
  border: 1px solid #ffffff20;
  border-radius: 23px;
  padding: 14px 15px;
  background: #0d1020a8;
  margin: 25px -2px 0;
}
.outcome-notifications strong {
  font-size: 15px;
  font-weight: 500;
}
.outcome-notifications small {
  display: block;
  color: #9394a3;
  font-size: 13px;
  line-height: 1.4;
  margin-top: 3px;
}
.outcome-chat {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: #ffffff13;
  color: #b6b7c2;
}
.outcome-switch {
  flex-shrink: 0;
  margin-left: auto;
  width: 44px;
  height: 27px;
  background: #ffffff30;
  border-radius: 20px;
  padding: 3px;
}
.outcome-switch:disabled {
  opacity: 1;
}
.outcome-switch[aria-checked="true"] {
  background: #2841ff;
}
.outcome-switch span {
  display: block;
  background: white;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  transition: transform 0.15s;
}
.outcome-switch[aria-checked="true"] span {
  transform: translateX(17px);
}
.outcome-unavailable {
  color: #9394a3;
  font-size: 12px;
}
:global(html[data-majlis-ui="client"] .app-frame:has(.order-outcome)) {
  background-image:
    linear-gradient(180deg, transparent 480px, #040509 640px),
    url("/design/background.png");
  background-size:
    100% 100%,
    100% auto;
  background-repeat: no-repeat;
}
</style>
