<script setup lang="ts">
import Icon from "~/components/ui/Icon.vue";
import type { ChatPresentation } from "~/types/chat";
const props = defineProps<{
  modelValue?: string;
  loading: boolean;
  sending: boolean;
  canSend: boolean;
  presentation: ChatPresentation;
  attachment: boolean;
  unavailableNote?: string;
}>();
const emit = defineEmits<{
  "update:modelValue": [text: string];
  send: [text: string];
  attachment: [];
}>();
// Validate the keyboard and form paths consistently.
function submit() {
  if (props.loading || props.sending || !props.canSend || !props.modelValue?.trim()) return;
  emit("send", props.modelValue);
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
  // Enter may confirm an IME candidate instead of submitting the message.
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  submit();
}
function onInput(event: Event) {
  if (event.target instanceof HTMLTextAreaElement)
    emit("update:modelValue", event.target.value);
}
</script>
<template>
  <div class="reader-compose">
    <p class="reader-compose-note" role="status">
      {{
        !loading && !canSend
          ? unavailableNote || "Отправка недоступна · можно подготовить текст"
          : presentation.replyNote || "Переписка сохраняется в приложении"
      }}
    </p>
    <form @submit.prevent="submit">
      <button
        type="button"
        class="reader-attachment"
        aria-label="Прикрепить изображение"
        @click="emit('attachment')"
      >
        <Icon name="image" /></button
      ><textarea
        :value="modelValue"
        :disabled="loading || sending"
        @input="onInput"
        placeholder="Сообщение"
        aria-label="Сообщение"
        rows="1"
        @keydown="onKeydown"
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
</template>
<style scoped>
/* Keep long drafts scrollable without showing a scrollbar beside Send. */
.reader-compose textarea {
  scrollbar-width: none;
}
.reader-compose textarea::-webkit-scrollbar {
  display: none;
}

.reader-compose .reader-send:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
