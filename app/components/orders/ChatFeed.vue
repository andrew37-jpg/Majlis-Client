<script setup lang="ts">
import { computed, ref, nextTick, watch, onMounted, onBeforeUnmount } from "vue";
import ChatMessageBubble from "./ChatMessageBubble.vue";
import ChatSystemEvent from "./ChatSystemEvent.vue";
import { createChatTimeline } from "~/services/chat-timeline";
import type { ChatMessage, ChatPresentation } from "~/types/chat";
import type { OrderStatusEvent } from "~/types/order-contract";
const props = defineProps<{
  messages: ChatMessage[];
  events: OrderStatusEvent[];
  loading: boolean;
  sending: boolean;
  hasMore: boolean;
  refreshing: boolean;
  presentation: ChatPresentation;
  general: boolean;
}>();
const emit = defineEmits<{ quickSend: [text: string]; more: [] }>();
const feed = ref<HTMLElement | null>(null);
// Keep the latest message visible as the keyboard resizes the feed, while
// preserving the position of someone reading older messages.
let followBottom = true;
let feedResize: ResizeObserver | undefined;
function rememberScroll() {
  const el = feed.value;
  if (el) followBottom = el.scrollHeight - el.clientHeight - el.scrollTop <= 48;
}
onMounted(() => {
  if (!feed.value || typeof ResizeObserver === "undefined") return;
  feedResize = new ResizeObserver(() => {
    if (followBottom && feed.value) feed.value.scrollTop = feed.value.scrollHeight;
  });
  feedResize.observe(feed.value);
});
onBeforeUnmount(() => feedResize?.disconnect());
const prepareTimeline = createChatTimeline();
// Draft changes belong to the composer and never invalidate this computed feed.
const timeline = computed(() => prepareTimeline(props.messages, props.events));
const messageAnimations = new Set<Animation>();
onBeforeUnmount(() => { for (const animation of messageAnimations) animation.cancel(); });
watch(() => props.messages.map(m => m.id), async (ids, previous, onCleanup) => {
  // First load/history restoration must not animate every stored message.
  if (!previous?.length || props.loading || ids.length <= previous.length) return;
  // Set membership avoids scanning the old list for every message.
  const previousIds = new Set(previous);
  const added = new Set(ids.filter(id => !previousIds.has(id)));
  let cancelled = false;
  onCleanup(() => { cancelled = true; });
  await nextTick();
  if (cancelled || !feed.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const node of feed.value.querySelectorAll<HTMLElement>("[data-message-id]")) {
    if (!added.has(node.dataset.messageId)) continue;
    const animation = node.animate([{ opacity: 0, translate: "0 10px" }, { opacity: 1, translate: "0 0" }], { duration: 300, easing: "cubic-bezier(.22,.8,.2,1)" });
    messageAnimations.add(animation);
    animation.finished.catch(() => {}).finally(() => messageAnimations.delete(animation));
  }
});
watch(
  () => props.messages.length,
  async (length, previousLength, onCleanup) => {
    const element = feed.value;
    if (!element || length <= previousLength) return;
    // Measure before Vue updates the DOM; preserve the position while reading history.
    const nearBottom = element.scrollHeight - element.clientHeight - element.scrollTop <= 48;
    // A historical client message arriving during refresh is not a new send.
    const ownMessage = props.sending && props.messages.at(-1)?.authorRole === "client";
    if (previousLength > 0 && !nearBottom && !ownMessage) return;
    let cancelled = false;
    onCleanup(() => { cancelled = true; });
    await nextTick();
    if (!cancelled && feed.value === element) element.scrollTop = element.scrollHeight;
  },
  { flush: "pre" },
);
</script>
<template>
    <div
      ref="feed"
      class="reader-feed"
      @scroll.passive="rememberScroll"
      role="log"
      aria-live="polite"
      :aria-label="general ? 'Переписка с менеджером' : 'Сообщения заказа'"
    >
      <p v-if="loading" role="status">Загружаем сообщения…</p>
      <div
        v-if="!loading || presentation.managerName"
        class="reader-manager"
      >
        <span>{{ presentation.managerName?.[0] || "М" }}</span>
        <div>
          <template v-if="presentation.managerName">
            {{ presentation.managerName }},
            {{ general ? "менеджер MAJLIS" : "ваш менеджер" }}
          </template>
          <template v-else>Менеджер MAJLIS</template>
          <small>{{
            presentation.managerNote || (general ? "Вопросы о товарах, наличии и доставке" : "Вопросы по вашему заказу")
          }}</small>
        </div>
      </div>
      <template v-for="row in timeline" :key="row.key">
        <time
          v-if="row.showDay"
          class="reader-day"
          :datetime="row.message.createdAt"
          >{{ row.dayLabel }}</time
        >
        <ChatSystemEvent v-if="row.message.kind === 'system'" :m="row.message" />
        <ChatMessageBubble v-else :m="row.message" :time-label="row.timeLabel" />
      </template>
      <div v-if="general && !messages.length" class="reader-quick">
        <button
          v-for="q in ['Есть в наличии?', 'Сколько везти?', 'Как оплатить?']"
          :key="q"
          :disabled="loading || sending"
          @click="emit('quickSend', q)"
        >
          {{ q }}
        </button>
      </div>
      <p v-if="!loading && !timeline.length && !general" class="reader-empty">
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
</template>
