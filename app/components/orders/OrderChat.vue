<script setup>
import { useHaptics } from "~/stores/haptics.js";
const haptics = useHaptics();
import { ref, computed, nextTick, onMounted, onScopeDispose } from "vue";
import { useApp } from "~/stores/app.js";
import { useService } from "~/composables/useService.js";
import { createChatSender, mergeMessages } from "~/services/chat.js";
import ChatConversation from "./ChatConversation.vue";
const props = defineProps({
  presentation: { type: Object, default: () => ({}) },
  emptyPrompt: Boolean,
  conversation: Boolean,
  orderId: { type: String, required: true },
});
const app = useApp(),
  { service } = useService();
const rows = ref([]),
  text = computed({
    get: () => app.chatDrafts[props.orderId] || "",
    set: (value) => {
      app.chatDrafts[props.orderId] = value;
    },
  }),
  hasMore = ref(false),
  refreshing = ref(false),
  error = ref(""),
  readError = ref(""),
  loading = ref(true),
  sending = ref(false),
  canSend = ref(false),
  unread = ref("0"),
  feed = ref(null);
if (!app.chatStates[props.orderId]) app.chatStates[props.orderId] = {};
const sendState = app.chatStates[props.orderId];
const send = createChatSender(
  service.sendMessage,
  () => crypto.randomUUID(),
  sendState,
);
const controller = new AbortController();
let alive = true,
  fetching = false,
  observer,
  cursor = "0",
  readSequence = "0",
  seenSequence = "0",
  marking = false;
const visible = () =>
  document.visibilityState === "visible" && !app.sheet && app.authorized;
function messageDay(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })
    : "Дата не указана";
}
function messageTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
    : "—";
}
async function markRead() {
  if (marking || !visible() || BigInt(seenSequence) <= BigInt(readSequence))
    return;
  marking = true;
  try {
    while (alive && visible() && BigInt(seenSequence) > BigInt(readSequence)) {
    const target = seenSequence;
    const result = await service.markChatRead(
      props.orderId,
      target,
      controller.signal,
    );
    if (alive) {
      if (BigInt(result.lastReadSequence) <= BigInt(readSequence))
        throw new Error("Read cursor did not advance");
      readSequence = String(result.lastReadSequence);
      unread.value = String(result.unreadCount);
      readError.value = "";
    }
    }
  } catch (e) {
    if (alive && e.name !== "AbortError")
      readError.value = "Не удалось отметить сообщения прочитанными.";
  } finally {
    marking = false;
  }
}
async function observeRows() {
  await nextTick();
  if (!alive || !feed.value) return;
  observer?.disconnect();
  observer = new IntersectionObserver(
    (entries) => {
      if (!visible()) return;
      for (const entry of entries)
        if (entry.isIntersecting && entry.intersectionRatio >= 1) {
          const value = entry.target.dataset.sequence;
          if (BigInt(value) > BigInt(seenSequence)) seenSequence = value;
        }
      markRead();
    },
    { threshold: 1 },
  );
  (feed.value?.$el || feed.value)
    .querySelectorAll("[data-sequence]")
    .forEach((el) => observer.observe(el));
}
async function refresh(advance = false) {
  if (fetching || !alive) return;
  fetching = true;
  refreshing.value = true;
  error.value = "";
  try {
    do {
      const page = await service.chatMessages(
        props.orderId,
        cursor,
        controller.signal,
      );
      if (!alive) return;
      const next = String(page.nextAfter);
      if (page.hasMore && BigInt(next) <= BigInt(cursor))
        throw new Error("Сервер не продвинул курсор чата. Повторите загрузку.");
      rows.value = mergeMessages(rows.value, page.items);
      cursor = next;
      canSend.value = page.canSend;
      unread.value = String(page.unreadCount);
      if (BigInt(page.lastReadSequence) > BigInt(readSequence))
        readSequence = String(page.lastReadSequence);
      hasMore.value = page.hasMore;
    } while (hasMore.value && advance !== true && alive);
    await observeRows();
  } catch (e) {
    if (alive && e.name !== "AbortError") {
      error.value = e.message;
      haptics.play("error");
    }
  } finally {
    fetching = false;
    refreshing.value = false;
    if (alive) loading.value = false;
  }
}
function visibilityChanged() {
  if (visible()) observeRows();
}
async function submit() {
  if (sending.value || !canSend.value) return;
  if (!text.value.trim()) {
    if (props.emptyPrompt) app.notify("Выберите вопрос или напишите свой");
    return;
  }
  sending.value = true;
  error.value = "";
  const draft = text.value;
  try {
    const result = await send(props.orderId, draft, controller.signal);
    // Clear the shared draft after success even if navigation disposed this instance.
    if (app.chatStates[props.orderId] === sendState && text.value === draft)
      text.value = "";
    if (!alive) return;
    rows.value = mergeMessages(rows.value, [result]);
    haptics.play("success");
    await refresh();
  } catch (e) {
    if (alive && e.name !== "AbortError") {
      error.value = e.message;
      haptics.play("error");
    }
  } finally {
    if (alive) sending.value = false;
  }
}
onMounted(() => {
  refresh();
  document.addEventListener("visibilitychange", visibilityChanged);
});
onScopeDispose(() => {
  alive = false;
  controller.abort();
  observer?.disconnect();
  document.removeEventListener("visibilitychange", visibilityChanged);
});
</script>
<template>
  <ChatConversation
    v-if="conversation"
    ref="feed"
    :messages="rows"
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
              new Date(rows[index - 1].createdAt).toLocaleDateString(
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
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="readError" class="error" role="alert">{{ readError }}</p>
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
      <label class="field"
        ><span :class="{ 'sr-only': conversation }">Сообщение менеджеру</span
        ><textarea
          v-model="text"
          rows="3"
          :disabled="loading || sending || !canSend"
          :placeholder="conversation ? 'Сообщение' : 'Напишите сообщение'"
        />
      </label>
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
