<script setup>
import { ref, nextTick, watch } from "vue";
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
  if (props.sending || !props.canSend) return;
  emit("update:modelValue", text);
  nextTick(() => emit("send"));
}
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
      <div v-if="presentation.managerName" class="reader-manager">
        <span>{{ presentation.managerName[0] }}</span>
        <div>
          {{ presentation.managerName }},
          {{ general ? "менеджер MAJLIS" : "ваш менеджер"
          }}<small v-if="presentation.managerNote">{{
            presentation.managerNote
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
          :disabled="!canSend || sending"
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
      <p>
        {{ presentation.replyNote || "Сообщения сохраняются в приложении." }}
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
          :disabled="loading || sending || !canSend"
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
      <p v-if="!loading && !canSend" role="status">
        Отправка сообщений пока недоступна.
      </p>
    </div>
  </section>
</template>
<style src="./chat-reference.css"></style>
