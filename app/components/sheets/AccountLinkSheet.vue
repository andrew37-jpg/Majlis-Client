<script setup lang="ts">
import Icon from "~/components/ui/Icon.vue";
import type { AccountLinkView } from "~/types/api";
import { ref, computed, onScopeDispose } from "vue";
import { useService } from "~/composables/useService";
import { useApp } from "~/stores/app";
import { errorInfo } from "~/utils/errors";
import { copyText } from "~/integrations/telegram";
import UiInlineError from "~/components/ui/UiInlineError.vue";

const { service } = useService();
const app = useApp(),
  owner = app.sheet;
const code = ref(""),
  busy = ref(false),
  error = ref(""),
  success = ref("");
const link = ref<AccountLinkView | null>(null),
  linkToken = ref(""),
  finished = ref(false);
const dirty = computed(() => !!code.value);
defineExpose({ busy, dirty });
let alive = true;
onScopeDispose(() => {
  alive = false;
});
async function run(fn: (current: () => void) => Promise<void>) {
  if (busy.value || !alive || app.sheet !== owner) return;
  busy.value = true;
  error.value = success.value = "";
  function current() {
    if (!alive || app.sheet !== owner)
      throw new DOMException("Aborted", "AbortError");
  }
  try {
    await fn(current);
  } catch (e) {
    if (alive && app.sheet === owner) error.value = errorInfo(e).message;
  } finally {
    if (alive) busy.value = false;
  }
}
function copyToken() {
  return run(async (current) => {
    await copyText(linkToken.value);
    current();
    success.value = "Скопировано";
  });
}
function createLink() {
  run(async (current) => {
    const r = await service.createLink();
    current();
    link.value = r.request;
    linkToken.value = r.linkToken;
    finished.value = false;
  });
}
function acceptLink() {
  run(async (current) => {
    const token = code.value.trim();
    if (!token) throw new Error("Введите код из другого мессенджера.");
    const result = await service.acceptLink(token);
    current();
    code.value = "";
    link.value = result;
    linkToken.value = "";
    finished.value = true;
    success.value =
      "Код принят сервером. Подтвердите связь в исходном мессенджере.";
  });
}
function refreshLink() {
  run(async (current) => {
    const result = await service.link(link.value!.id);
    current();
    link.value = result;
  });
}
function confirmLink() {
  run(async (current) => {
    const request = link.value;
    if (
      !request?.candidate?.identityId ||
      Date.now() >= Date.parse(request.expiresAt)
    )
      throw new Error("Обновите состояние заявки перед подтверждением.");
    const result = await service.confirmLink(
      request.id,
      request.candidate.identityId,
    );
    current();
    link.value = result;
    finished.value = true;
    linkToken.value = "";
    success.value = "Связь подтверждена сервером.";
  });
}
function cancelLink() {
  run(async (current) => {
    const result = await service.cancelLink(link.value!.id);
    current();
    link.value = result;
    finished.value = true;
    linkToken.value = "";
    success.value = "Заявка отменена.";
  });
}
</script>
<template>
  <p>
    Создайте код и введите его в клиенте другого мессенджера. Затем проверьте
    кандидата и подтвердите связь здесь.
  </p>
  <form @submit.prevent="acceptLink()">
    <label class="field"
      >Код из другого мессенджера<input
        v-model="code"
        :disabled="busy"
        autocomplete="off" /></label
    ><button class="button" :disabled="busy || !code.trim()">
      Принять код
    </button>
  </form>
  <button class="button primary" :disabled="busy" @click="createLink()">
    {{ link ? "Создать новый код" : "Создать код" }}
  </button>
  <div v-if="link && !finished" class="card">
    <small
      >Действует до
      {{ new Date(link.expiresAt).toLocaleTimeString("ru-RU") }}</small
    ><button v-if="linkToken" class="row full" @click="copyToken()">
      {{ linkToken }}<Icon name="copy" />
    </button>
    <p>Состояние: {{ link.status }}</p>
    <button class="button" :disabled="busy" @click="refreshLink()">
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
        @click="confirmLink()"
      >
        Подтвердить этот аккаунт
      </button>
    </div>
    <button class="button" :disabled="busy" @click="cancelLink()">
      Отменить заявку
    </button>
  </div>
  <p v-if="busy" role="status" class="muted">Подождите…</p>
  <UiInlineError v-if="error" role="alert">{{ error }}</UiInlineError>
  <p v-if="success" role="status">{{ success }}</p>
</template>

<style scoped>
form .field {
  margin: 8px 0;
}
</style>
