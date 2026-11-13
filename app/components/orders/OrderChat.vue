<script setup lang="ts">
import UiField from "~/components/ui/UiField.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { PropType } from "vue";
import type { ChatPresentation } from "~/types/chat";
import type { OrderStatusEvent } from "~/types/order-contract";
import { useHaptics } from "~/stores/haptics.ts";
import { useApp } from "~/stores/app.ts";
import { useService } from "~/composables/useService.ts";
import { useOrderChat } from "~/composables/useOrderChat.ts";
import ChatConversation from "./ChatConversation.vue";
const haptics = useHaptics();
const props = defineProps({
  presentation: { type: Object as PropType<ChatPresentation>, default: () => ({}) },
  events: { type: Array as PropType<OrderStatusEvent[]>, default: () => [] },
  draftKey: String,
  emptyPrompt: Boolean,
  conversation: Boolean,
  orderId: { type: String, required: true },
});
const app = useApp(),
  { service } = useService();
const {
  rows,
  text,
  hasMore,
  refreshing,
  error,
  readError,
  loading,
  sending,
  retrySend,
  canSend,
  unread,
  feed,
  refresh,
  submit,
} = useOrderChat(props, { app, service, haptics });
</script>
<template>
  <ChatConversation
    v-if="conversation"
    ref="feed"
    :messages="rows"
    :events="events"
    v-model="text"
    :loading="loading"
    :sending="sending"
    :can-send="canSend"
    :error="error"
    :retry-send="retrySend"
    :unavailable-note="draftKey && !error ? 'В этом чате нельзя отправить сообщение. Вернитесь к товару и выберите другой активный заказ.' : undefined"
    :read-error="readError"
    :has-more="hasMore"
    :refreshing="refreshing"
    :presentation="presentation"
    @send="submit"
    @more="refresh(true)"
    @refresh="refresh()"
  />
  <section v-else class="card order-chat" aria-label="Чат заказа">
    <h3>
      Чат заказа
      <small v-if="unread !== '0'">Непрочитанных: {{ unread }}</small>
    </h3>
    <p v-if="loading" role="status">Загружаем сообщения…</p>
    <div
      ref="feed"
      class="chat-feed"
      role="log"
      aria-live="polite"
      aria-label="Сообщения заказа"
    >
      <article
        v-for="m in rows"
        :key="m.id"
        class="chat-message"
        :class="{ 'from-client': m.authorRole === 'client' }"
      >
        <strong>{{ m.authorName }}</strong>
        <p>{{ m.text }}</p>
        <small
          >{{ m.createdAt ? new Date(m.createdAt).toLocaleString("ru-RU") : "Время не указано" }} ·
          {{ m.status === "sent" ? "Сохранено в чате" : m.status }}</small
        >
        <span
          :data-sequence="String(m.sequence)"
          class="read-marker"
          aria-hidden="true"
        />
      </article>
    </div>
    <p v-if="!loading && !error && !rows.length" class="muted">
      Сообщений пока нет.
    </p>
    <UiInlineError v-if="error" class="error" role="alert">{{ error }}</UiInlineError>
    <UiInlineError v-if="readError" class="error" role="alert">{{ readError }}</UiInlineError>
    <p v-if="hasMore" class="muted">
      Показана часть переписки с начала. Загрузите следующие сообщения, чтобы
      дойти до новых.
    </p>
    <button
      v-if="hasMore"
      class="button"
      :disabled="refreshing"
      @click="refresh(true)"
    >
      {{ refreshing ? "Загружаем…" : "Загрузить следующие 50 сообщений" }}
    </button>
    <button
      v-else
      class="button"
      :disabled="refreshing"
      @click="refresh()"
    >
      Обновить чат
    </button>
    <form @submit.prevent="submit">
      <UiField class="field"
        ><span>Сообщение менеджеру</span
        ><textarea
          v-model="text"
          rows="3"
          :disabled="loading || sending || !canSend"
          placeholder="Напишите сообщение"
        />
      </UiField>
      <button
        class="button primary"
        :disabled="
          loading || sending || !canSend || (!text.trim() && !emptyPrompt)
        "
      >
        {{ sending ? "Отправляем…" : "Отправить в чат" }}
      </button>
    </form>
    <p v-if="!loading && !canSend" class="muted">
      Отправка сообщений для этого заказа недоступна.
    </p>
    <p class="muted chat-disclaimer">Сообщения сохраняются в приложении.</p>
  </section>
</template>
<style scoped>
.read-marker {
  display: block;
  height: 1px;
}
.order-chat {
  min-width: 0;
  margin-block: 20px;
  overflow-wrap: anywhere;
}
.chat-feed {
  max-height: 360px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.chat-message {
  padding: 12px;
  margin-block: 8px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.07);
}
.chat-message p {
  white-space: pre-wrap;
  margin-block: 8px;
}
.from-client {
  background: rgba(30, 59, 255, 0.22);
}
</style>
