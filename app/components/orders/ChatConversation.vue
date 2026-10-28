<script setup>
import { ref, nextTick, watch, onBeforeUnmount } from "vue";
import Icon from "../ui/Icon.vue";
const props = defineProps({
  messages: { type: Array, default: () => [] },
  modelValue: String,
  loading: Boolean,
  sending: Boolean,
  canSend: Boolean,
  error: String,
  readError: String,
  hasMore: Boolean,
  refreshing: Boolean,
  presentation: { type: Object, default: () => ({}) },
  general: Boolean,
});
const emit = defineEmits([
  "update:modelValue",
  "send",
  "more",
  "refresh",
  "attachment",
]);
const feed = ref(null),
  attachment = ref(false);
function day(m) {
  if (m.dayLabel) return m.dayLabel;
  const d = new Date(m.createdAt);
  return Number.isFinite(d.getTime())
    ? d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })
    : "Дата не указана";
}
function time(m) {
  return (
    m.timeLabel ||
    new Date(m.createdAt).toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    })
  );
}
function send(text) {
  if (props.loading || props.sending) return;
  emit("update:modelValue", text);
  if (props.canSend) nextTick(() => emit("send"));
}
const messageAnimations = new Set();
onBeforeUnmount(() => { for (const animation of messageAnimations) animation.cancel(); });
watch(() => props.messages.map(m => m.id), async (ids, previous) => {
  // First load/history restoration must not animate every stored message.
  if (!previous?.length || props.loading || ids.length <= previous.length) return;
  const added = new Set(ids.filter(id => !previous.includes(id)));
  await nextTick();
  if (!feed.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const node of feed.value.querySelectorAll("[data-message-id]")) {
    if (!added.has(node.dataset.messageId)) continue;
    const animation = node.animate([{ opacity: 0, translate: "0 10px" }, { opacity: 1, translate: "0 0" }], { duration: 300, easing: "cubic-bezier(.22,.8,.2,1)" });
    messageAnimations.add(animation);
    animation.finished.catch(() => {}).finally(() => messageAnimations.delete(animation));
  }
});
watch(
  () => props.messages.length,
  async () => {
    await nextTick();
    if (feed.value) feed.value.scrollTop = feed.value.scrollHeight;
  },
);
</script>
<template>
  <section class="chat-reader" aria-label="Переписка">
    <div
      ref="feed"
      class="reader-feed"
      role="log"
      aria-live="polite"
      aria-label="Сообщения заказа"
    >
      <p v-if="loading" role="status">Загружаем сообщения…</p>
      <div
        v-if="presentation.managerName || (general && !loading && !messages.length)"
        class="reader-manager"
      >
        <span>{{ presentation.managerName?.[0] || "М" }}</span>
        <div>
          <template v-if="presentation.managerName">
            {{ presentation.managerName }},
            {{ general ? "менеджер MAJLIS" : "ваш менеджер" }}
          </template>
          <template v-else>Менеджер MAJLIS</template>
          <small v-if="presentation.managerNote || general">{{
            presentation.managerNote || "Вопросы о товарах, наличии и доставке"
          }}</small>
        </div>
      </div>
      <template v-for="(m, i) in messages" :key="m.id">
        <time
          v-if="!i || day(m) !== day(messages[i - 1])"
          class="reader-day"
          :datetime="m.createdAt"
          >{{ day(m) }}</time
        >
        <div v-if="m.kind === 'system'" class="reader-event">
          <Icon name="check" />{{ m.text
          }}<span :data-sequence="String(m.sequence)" class="read-marker" />
        </div>
        <div
          v-else
          class="reader-message"
          :data-message-id="m.id"
          :class="{ 'is-mine': m.authorRole === 'client' }"
        >
          <small v-if="m.authorRole !== 'client'" class="reader-author"
            >{{ m.authorName
            }}{{ m.authorRole === "manager" ? " · менеджер" : "" }}</small
          >
          <article>
            <p>{{ m.text }}</p>
            <img
              v-if="m.localImage"
              :src="m.localImage"
              alt="Прикреплённое изображение"
            /><small
              >{{ time(m)
              }}<template v-if="m.authorRole === 'client'">
                ·
                {{
                  m.readLabel ||
                  (m.status === "sent" ? "Сохранено в чате" : m.status)
                }}</template
              ></small
            ><span :data-sequence="String(m.sequence)" class="read-marker" />
          </article>
        </div>
      </template>
      <div v-if="general && !messages.length" class="reader-quick">
        <button
          v-for="q in ['Есть в наличии?', 'Сколько везти?', 'Как оплатить?']"
          :key="q"
          :disabled="loading || sending"
          @click="send(q)"
        >
          {{ q }}
        </button>
      </div>
      <p v-if="!loading && !messages.length && !general" class="reader-empty">
        Сообщений пока нет.
      </p>
      <button
        v-if="hasMore"
        class="text-button"
        :disabled="refreshing"
        @click="emit('more')"
      >
        Загрузить следующие сообщения
      </button>
    </div>
    <p v-if="error || readError" class="error" role="alert">
      {{ error || readError }}
      <button @click="emit('refresh')">Повторить</button>
    </p>
    <button
      v-if="!general"
      class="text-button reader-refresh"
      :disabled="loading || refreshing"
      @click="emit('refresh')"
    >
      {{ refreshing ? "Обновляем…" : "Обновить сообщения" }}
    </button>
    <div class="reader-compose">
      <p class="reader-compose-note" role="status">
        {{ !loading && !canSend
          ? "Отправка недоступна · можно подготовить текст"
          : presentation.replyNote || "Переписка сохраняется в приложении" }}
      </p>
      <form @submit.prevent="send(modelValue || '')">
        <button
          type="button"
          class="reader-attachment"
          aria-label="Прикрепить изображение"
          @click="
            presentation.attachments
              ? emit('attachment')
              : (attachment = !attachment)
          "
        >
          <Icon name="image" /></button
        ><textarea
          :value="modelValue"
          :disabled="loading || sending"
          @input="emit('update:modelValue', $event.target.value)"
          placeholder="Сообщение"
          aria-label="Сообщение"
          rows="1"
          @keydown.enter.exact.prevent="send(modelValue || '')"
        /><button
          class="reader-send"
          aria-label="Отправить сообщение"
          :disabled="loading || sending || !canSend || !modelValue?.trim()"
        >
          <Icon name="up" />
        </button>
      </form>
      <p v-if="attachment" role="status">
        Прикрепление изображений пока недоступно.
      </p>
    </div>
  </section>
</template>
<style src="./chat-reference.css"></style>
