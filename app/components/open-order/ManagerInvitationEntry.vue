<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "#imports";
import { copiedOrderInvitation } from "~/services/open-order";
import UiField from "~/components/ui/UiField.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";

const props = defineProps<{ username: string }>();
const router = useRouter();
const value = ref("");
const error = ref("");
async function open() {
  const startapp = copiedOrderInvitation(
    value.value,
    location.origin,
    props.username,
  );
  if (!startapp) {
    error.value = "Вставьте полную ссылку на заказ из переписки с менеджером.";
    return;
  }
  await router.replace({ path: "/open-order", query: { startapp } });
}
</script>
<template>
  <form class="invite-entry" @submit.prevent="open">
    <UiField
      >Ссылка от менеджера
      <input
        v-model="value"
        type="text"
        inputmode="url"
        autocomplete="off"
        autocapitalize="none"
        :spellcheck="false"
        required
        :aria-invalid="!!error"
        :aria-describedby="error ? 'invite-error' : undefined"
        placeholder="Вставьте персональную ссылку"
        @input="error = ''"
      />
    </UiField>
    <UiInlineError v-if="error" id="invite-error">{{ error }}</UiInlineError>
    <button class="order-entry-action" type="submit">Перейти к форме</button>
  </form>
</template>
<style scoped>
.invite-entry,
.invite-entry label {
  display: grid;
  gap: 12px;
  text-align: left;
}
input {
  width: 100%;
  box-sizing: border-box;
  min-height: var(--field-height);
  padding: 10px 12px;
  border-radius: var(--field-radius);
  border: 1px solid var(--stroke);
  background: var(--well);
  color: var(--ink);
  font: inherit;
}
input:focus-visible {
  outline: 2px solid var(--focus);
}
</style>
