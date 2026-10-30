<script setup lang="ts">
import Icon from "~/components/ui/Icon.vue";
import type { ChatMessage } from "~/types/chat";
defineProps<{ m: ChatMessage }>();
</script>
<template>
  <div class="reader-event">
    <Icon name="check" /><span class="reader-event-text">{{ m.text }}</span
    ><span
      v-if="m.sequence != null"
      :data-sequence="String(m.sequence)"
      class="read-marker"
    />
  </div>
</template>
