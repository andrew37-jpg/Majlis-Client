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
  canSend,
  unread,
  feed,
  refresh,
  submit,
  markRead,
} = useOrderChat(props, { app, service, haptics });
function messageDay(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })
    : "Дата не указана";
}
function messageTime(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
    : "—";
}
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
    :read-error="readError"
    :has-more="hasMore"
    :refreshing="refreshing"
    :presentation="presentation"
    @send="submit"
    @more="refresh(true)"
    @refresh="refresh()"
  />
  <section
    v-else
    class="card order-chat"
    :class="{ 'chat-conversation': conversation }"
    aria-label="Чат заказа"
  >
    <h3 :class="{ 'sr-only': conversation }">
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
      <template v-for="(m, index) in rows" :key="m.id">
        <time
          v-if="
            conversation &&
            (index === 0 ||
              new Date(rows[index - 1]!.createdAt).toLocaleDateString(
                'ru-RU',
              ) !== new Date(m.createdAt).toLocaleDateString('ru-RU'))
          "
          class="chat-day"
          :datetime="m.createdAt"
          >{{ messageDay(m.createdAt) }}</time
        >
        <article
          class="chat-message"
          :class="{ 'from-client': m.authorRole === 'client' }"
        >
          <strong>{{ m.authorName }}</strong>
          <p>{{ m.text }}</p>
          <small
            >{{
              conversation
                ? messageTime(m.createdAt)
                : new Date(m.createdAt).toLocaleString("ru-RU")
            }}
            · {{ m.status === "sent" ? "Сохранено в чате" : m.status }}</small
          >
          <span
            :data-sequence="String(m.sequence)"
            class="read-marker"
            aria-hidden="true"
          />
        </article>
      </template>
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
      v-else-if="!conversation || error || readError"
      class="button"
      :disabled="refreshing"
      @click="refresh()"
    >
      Обновить чат
    </button>
    <form @submit.prevent="submit">
      <UiField class="field"
        ><span :class="{ 'sr-only': conversation }">Сообщение менеджеру</span
        ><textarea
          v-model="text"
          rows="3"
          :disabled="loading || sending || !canSend"
          :placeholder="conversation ? 'Сообщение' : 'Напишите сообщение'"
        />
      </UiField>
      <button
        class="button primary"
        :aria-label="
          conversation
            ? sending
              ? 'Отправляем…'
              : 'Отправить в чат'
            : undefined
        "
        :disabled="
          loading || sending || !canSend || (!text.trim() && !emptyPrompt)
        "
      >
        <template v-if="conversation"
          ><span aria-hidden="true">↑</span></template
        ><template v-else>{{
          sending ? "Отправляем…" : "Отправить в чат"
        }}</template>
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
