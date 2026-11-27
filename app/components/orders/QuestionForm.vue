<script setup lang="ts">
import UiInlineError from "~/components/ui/UiInlineError.vue";
import { errorInfo } from "~/utils/errors";
import { computed, ref } from "vue";
import { useService } from "~/composables/useService.ts";
import { useApp } from "~/stores/app.ts";
import { createRequestSender } from "~/services/requests.ts";
const props = defineProps({
  orderId: { type: String, required: true },
  orderNumber: String as import("vue").PropType<string | null>,
});
const { service } = useService(),
  app = useApp();
if (!app.questionStates[props.orderId])
  app.questionStates[props.orderId] = { text: "", sent: [], request: {} };
const state = app.questionStates[props.orderId]!,
  error = ref("");
const text = computed({ get: () => state.text, set: (v) => (state.text = v) });
const send = createRequestSender(
  service.createRequest,
  () => crypto.randomUUID(),
  state.request,
);
async function submit() {
  if (state.request.busy) return;
  const message = text.value.trim();
  if (!message) {
    app.notify("Выберите вопрос или напишите свой");
    return;
  }
  error.value = "";
  try {
    const result = await send(props.orderId, "contact_manager", message);
    state.sent.push({ id: result.id, text: result.message || message });
    if (text.value.trim() === message) text.value = "";
  } catch (e) {
    if (errorInfo(e).name !== "AbortError") error.value = errorInfo(e).message;
  }
}
</script>
<template>
  <section class="question-form" aria-label="Вопрос менеджеру">
    <div class="buyer-caption">БЫСТРЫЙ ВОПРОС</div>
    <div class="buyer-questions">
      <button
        v-for="q in ['Можно другой цвет?', 'Можно быстрее?', 'Есть гарантия?']"
        :key="q"
        :disabled="state.request.busy"
        @click="text = q"
      >
        {{ q }}
      </button>
    </div>
    <form @submit.prevent="submit">
      <label for="order-question" class="buyer-caption">ИЛИ СВОЙ</label>
      <textarea
        id="order-question"
        v-model="text"
        maxlength="2000"
        :disabled="state.request.busy"
        placeholder="Напишите вопрос по заказу"
      />
      <UiInlineError v-if="error" class="error" role="alert">{{ error }}</UiInlineError>
      <div
        v-for="message in state.sent"
        :key="message.id"
        class="question-receipt"
      >
        <p class="question-outgoing">
          {{ message.text }}<small v-if="orderNumber">{{ orderNumber }}</small>
        </p>
        <p class="question-confirmation" role="status">
          Обращение сохранено. Вы можете продолжить оформление.
        </p>
      </div>
      <div class="question-actions">
        <button
          class="buyer-primary"
          :disabled="state.request.busy"
          type="submit"
        >
          {{ state.request.busy ? "Отправляем…" : "Отправить" }}
        </button>
      </div>
    </form>
  </section>
</template>
<style scoped>
.question-form {
  padding-bottom: 110px;
  animation: none !important;
  transform: none !important;
}
textarea {
  height: 88px;
  min-height: 88px;
  border-radius: 22px;
  padding: 14px;
  border: 1px solid #ffffff12;
  display: block;
  width: 100%;
  margin: 0;
  resize: none;
  font-size: 14px;
  background: #ffffff14;
}
.question-actions {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: max(0px, calc(100dvh - var(--viewport-height)));
  width: 100%;
  max-width: 430px;
  padding: 16px 14px
    calc(12px + max(var(--safe-bottom), env(safe-area-inset-bottom)));
  background: linear-gradient(transparent, #040509 35%);
  z-index: 20;
  padding-inline: 10px;
  padding-bottom: calc(
    10px + max(var(--safe-bottom), env(safe-area-inset-bottom))
  );
}
.question-actions button {
  width: 100%;
  min-height: 54px;
  border-radius: 30px;
  background: white;
  color: #11131e;
  font-weight: 600;
  font-size: 15px;
}
.question-receipt {
  display: flex;
  flex-direction: column;
  margin: 10px 0;
  gap: 8px;
}
.question-receipt p {
  font-size: 14px;
  line-height: 1.35;
  padding: 12px;
  margin: 0;
  max-width: 86%;
  overflow-wrap: anywhere;
}
.question-outgoing {
  align-self: flex-end;
  background: white;
  color: #11131e;
  border-radius: 18px 18px 5px 18px;
}
.question-confirmation {
  align-self: flex-start;
  background: #1c2344;
  border-radius: 18px 18px 18px 5px;
}

.buyer-caption {
  display: block;
  font: 400 11px/1.3 var(--font);
  letter-spacing: 0.07em;
  color: #93939f;
  margin: 22px 6px 8px;
}
.buyer-questions {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  scrollbar-width: none;
}
.buyer-questions::-webkit-scrollbar {
  display: none;
}
.buyer-questions button {
  flex: none;
  scroll-snap-align: start;
  white-space: nowrap;
  padding: 9px 14px;
  background: linear-gradient(#0d1426, #080c19);
  border: 1px solid #ffffff12;
  border-radius: 24px;
  font: 400 13px/1.4 var(--font);
}
.question-outgoing small {
  display: block;
  color: #90919c;
  font-size: 11px;
  line-height: 1.3;
  text-align: right;
  margin-top: 4px;
}
</style>
