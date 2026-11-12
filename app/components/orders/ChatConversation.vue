<script setup lang="ts">
import ChatComposer from "~/components/orders/ChatComposer.vue";
import ChatFeed from "~/components/orders/ChatFeed.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { PropType } from "vue";
import type { ChatMessage, ChatPresentation } from "~/types/chat";
import type { OrderStatusEvent } from "~/types/order-contract";
import { ref, nextTick } from "vue";
const props = defineProps({
  messages: { type: Array as PropType<ChatMessage[]>, default: () => [] },
  events: { type: Array as PropType<OrderStatusEvent[]>, default: () => [] },
  modelValue: String,
  loading: Boolean,
  sending: Boolean,
  canSend: Boolean,
  error: String,
  readError: String,
  hasMore: Boolean,
  refreshing: Boolean,
  presentation: { type: Object as PropType<ChatPresentation>, default: () => ({}) },
  general: Boolean,
  refreshable: Boolean,
  retrySend: Boolean,
  unavailableNote: String,
});
const emit = defineEmits<{ "update:modelValue": [value: string]; "send": []; "more": []; "refresh": []; "attachment": [] }>();
const attachment = ref(false);
function send(text: string) {
  if (props.loading || props.sending) return;
  emit("update:modelValue", text);
  if (props.canSend) nextTick(() => emit("send"));
}
</script>
<template>
  <section class="chat-reader" aria-label="Переписка">
    <ChatFeed :messages="messages" :events="events" :loading="loading" :sending="sending" :has-more="hasMore" :refreshing="refreshing" :presentation="presentation" :general="general" @quick-send="send" @more="emit('more')" />
    <UiInlineError v-if="error || readError" class="error" role="alert">
      {{ error || readError }}
      <button :disabled="retrySend && (sending || !canSend || !modelValue?.trim())" @click="retrySend ? emit('send') : emit('refresh')">{{ retrySend ? "Повторить отправку" : "Повторить" }}</button>
    </UiInlineError>
    <button
      v-if="!general || refreshable"
      class="text-button reader-refresh"
      :disabled="loading || refreshing"
      @click="emit('refresh')"
    >
      {{ refreshing ? "Обновляем…" : "Обновить сообщения" }}
    </button>
    <ChatComposer :unavailable-note="unavailableNote" :model-value="modelValue" :loading="loading" :sending="sending" :can-send="canSend" :presentation="presentation" :attachment="attachment" @update:model-value="emit('update:modelValue', $event)" @send="send" @attachment="presentation.attachments ? emit('attachment') : (attachment = !attachment)" />
  </section>
</template>
<style lang="scss" src="./chat-reference.scss"></style>
