<script setup lang="ts">
import Icon from "~/components/ui/Icon.vue";
import type { AccountLinkView } from "~/types/api";
const code = defineModel<string>("code", { required: true });
defineProps<{
  busy: boolean;
  link: AccountLinkView | null;
  linkToken: string;
  finished: boolean;
}>();
defineEmits<{
  acceptLink: [];
  createLink: [];
  refreshLink: [];
  confirmLink: [];
  cancelLink: [];
  copy: [value: string];
}>();
</script>
<template>
  <p>
    Создайте код и введите его в клиенте другого мессенджера. Затем проверьте
    кандидата и подтвердите связь здесь.
  </p>
  <form @submit.prevent="$emit('acceptLink')">
    <label class="field"
      >Код из другого мессенджера<input
        v-model="code"
        :disabled="busy"
        autocomplete="off" /></label
    ><button class="button" :disabled="busy || !code.trim()">
      Принять код
    </button>
  </form>
  <button class="button primary" :disabled="busy" @click="$emit('createLink')">
    {{ link ? "Создать новый код" : "Создать код" }}
  </button>
  <div v-if="link && !finished" class="card">
    <small
      >Действует до
      {{ new Date(link.expiresAt).toLocaleTimeString("ru-RU") }}</small
    ><button
      v-if="linkToken"
      class="row full"
      @click="$emit('copy', linkToken)"
    >
      {{ linkToken }}<Icon name="copy" />
    </button>
    <p>Состояние: {{ link.status }}</p>
    <button class="button" :disabled="busy" @click="$emit('refreshLink')">
      Проверить состояние
    </button>
    <div v-if="link.candidate">
      <h3>Проверьте аккаунт</h3>
      <p>
        {{ link.candidate.provider }} ·
        {{ link.candidate.displayName || link.candidate.username }}
      </p>
      <small>{{ link.candidate.identityId }}</small
      ><button
        class="button primary"
        :disabled="
          busy ||
          !link.candidate.identityId ||
          Date.now() >= Date.parse(link.expiresAt)
        "
        @click="$emit('confirmLink')"
      >
        Подтвердить этот аккаунт
      </button>
    </div>
    <button class="button" :disabled="busy" @click="$emit('cancelLink')">
      Отменить заявку
    </button>
  </div>
</template>

<style scoped>
form .field {
  margin: 8px 0;
}
</style>
