<script setup lang="ts">
import type { GeneralChatAdapter } from "~/types/general-chat";
import { useGeneralChat } from "~/composables/useGeneralChat";
import { useApp } from "~/stores/app";
import ChatConversation from "./ChatConversation.vue";
const props = defineProps<{ adapter?: GeneralChatAdapter }>();
const {
  rows,
  text,
  loading,
  refreshing,
  sending,
  hasMore,
  canSend,
  presentation,
  error,
  readError,
  feed,
  refresh,
  submit,
  retry,
} = useGeneralChat({ adapter: props.adapter, app: useApp() });
</script>
<template>
  <ChatConversation
    ref="feed"
    general
    :messages="rows"
    v-model="text"
    :loading="loading"
    :refreshing="refreshing"
    :refreshable="!!adapter"
    :sending="sending"
    :has-more="hasMore"
    :can-send="canSend"
    :presentation="presentation"
    :error="error"
    :read-error="readError"
    :unavailable-note="
      adapter
        ? undefined
        : 'Отправка пока недоступна. Текст остаётся в черновике.'
    "
    @send="submit"
    @refresh="retry"
    @more="refresh"
  />
</template>
