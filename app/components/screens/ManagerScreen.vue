<script setup lang="ts">
import { useRouter } from "#imports";
import UiActionRow from "~/components/ui/UiActionRow.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import type { ClientRequestDetails } from "~/types/api";
import { errorInfo } from "~/utils/errors";
import SupportContact from "~/components/ui/SupportContact.vue";
import OrderChat from "~/components/orders/OrderChat.vue";
import { ref, watch, onScopeDispose } from "vue";
import { useApp } from "~/stores/app.ts";
import { useService } from "~/composables/useService.ts";
import { useResource } from "~/composables/useResource.ts";
import { useSessionRequestSender } from "~/composables/useSessionRequestSender";
import ResourceState from "~/components/ui/ResourceState.vue";
import Icon from "~/components/ui/Icon.vue";
const router = useRouter();
const app = useApp(),
  { service, generalChat } = useService();
const question = ref("Где сейчас заказ?"),
  busy = ref(false),
  error = ref(""),
  sent = ref(false);
const send = useSessionRequestSender();
let alive = true;
onScopeDispose(() => {
  alive = false;
});
let retryAppend = false;
const {
  data,
  loading,
  error: loadError,
  load,
} = useResource(async (signal, append: boolean = false) => {
  retryAppend = append;
  const id = app.selection?.id;
  if (!id) return null;
  const previous = append ? rows.value : [];
  const page = await service.requests(
    id,
    { limit: 20, offset: previous.length },
    signal,
  );
  return { rows: [...previous, ...page], hasMore: page.length === 20 };
});
const rows = ref<ClientRequestDetails[]>([]);
watch(data, (value) => {
  if (value) rows.value = value.rows;
});
watch(
  () => app.selection?.id,
  () => {
    rows.value = [];
    sent.value = false;
    error.value = "";
    load();
  },
  { immediate: true },
);
async function submit() {
  if (busy.value) return;
  if (!app.selection) {
    app.open("choose");
    return;
  }
  const id = app.selection.id;
  const session = app.sessionVersion;
  busy.value = true;
  error.value = "";
  sent.value = false;
  try {
    await send(id, "contact_manager", question.value);
    if (alive && app.sessionVersion === session && app.selection?.id === id) {
      sent.value = true;
      await load();
    }
  } catch (e) {
    if (
      alive &&
      app.sessionVersion === session &&
      app.selection?.id === id &&
      errorInfo(e).name !== "AbortError"
    )
      error.value = errorInfo(e).message;
  } finally {
    if (alive) busy.value = false;
  }
}
</script>
<template>
  <section class="manager-heading">
    <span class="avatar manager-avatar big"><Icon name="chat" /></span>
    <h1>Менеджер</h1>
    <p>Обращения по вашему заказу</p>
  </section>
  <UiActionRow
    class="card row full manager-general-question"
    @click="router.push({ path: '/chats', query: { general: '1' } })"
  >
    <span class="thumb" aria-hidden="true"><Icon name="chat" /></span>
    <span class="row-content"
      ><strong>Вопрос без заказа</strong
      ><small>{{
        generalChat
          ? "По каталогу, наличию и доставке"
          : "Можно сохранить черновик. Отправка пока недоступна."
      }}</small></span
    >
    <Icon name="arrow" />
  </UiActionRow>
  <button
    class="card row full manager-order-picker"
    :disabled="busy"
    @click="app.open('choose')"
  >
    <span class="thumb" aria-hidden="true"><Icon name="box" /></span
    ><span class="row-content"
      ><small>Вопрос по заказу</small
      ><strong>{{
        app.selection?.previewName || app.selection?.number || "Выберите заказ"
      }}</strong></span
    >
  </button>
  <OrderChat
    v-if="app.selection"
    :key="app.selection.id"
    :order-id="app.selection.id"
  />
  <div class="section-label">Быстрый вопрос</div>
  <div class="chips manager-questions">
    <button
      v-for="q in ['Где сейчас заказ?', 'Можно быстрее?', 'Изменить доставку']"
      :key="q"
      :disabled="busy"
      :class="{ selected: question === q }"
      @click="
        question = q;
        sent = false;
      "
    >
      {{ q }}
    </button>
  </div>
  <button class="button primary" :disabled="busy" @click="submit">
    <Icon name="chat" />{{ busy ? "Сохраняем…" : `Спросить: ${question}` }}
  </button>
  <p v-if="sent" class="success" role="status">Обращение сохранено сервером.</p>
  <UiInlineError v-if="error" class="error" role="alert">{{
    error
  }}</UiInlineError>
  <p class="center muted">
    Обращение сохраняется вместе с номером заказа. Отправка уведомления в бот не
    подтверждена.
  </p>
  <button
    class="text-button correction"
    :disabled="busy"
    @click="
      app.selection
        ? app.open('correction', { order: app.selection })
        : app.open('choose')
    "
  >
    Нашли ошибку в данных? Сообщить
  </button>
  <ResourceState
    v-if="app.selection"
    :loading="loading"
    :error="loadError"
    :empty="!!data && !rows.length"
    @retry="load(retryAppend)"
    ><div class="card">
      <h3>Ваши обращения</h3>
      <div v-for="r in rows" :key="r.id" class="item">
        <p>{{ r.message || "Просьба связаться" }}</p>
        <small>{{
          r.status === "resolved"
            ? "Закрыто"
            : r.status === "open"
              ? "Открыто"
              : r.status || "Статус не передан"
        }}</small>
      </div>
    </div>
    <button
      v-if="data?.hasMore"
      class="button"
      :disabled="loading"
      @click="load(true)"
    >
      Ещё обращения
    </button></ResourceState
  >
  <SupportContact />
</template>
