<script setup lang="ts">
import type { ChatMessage } from "~/types/chat";
defineProps<{ m: ChatMessage; timeLabel: string }>();
</script>
<template>
  <div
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
        >{{ timeLabel
        }}<template v-if="m.authorRole === 'client' && (m.readLabel || m.status)">
          ·
          {{
            m.readLabel || (m.status === "sent" ? "Сохранено в чате" : m.status)
          }}</template
        ></small
      ><span
        v-if="m.sequence != null || m.id"
        :data-sequence="m.sequence != null ? String(m.sequence) : undefined"
        :data-read-message-id="m.id"
        class="read-marker"
      />
    </article>
  </div>
</template>
