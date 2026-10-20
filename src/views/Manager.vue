<script setup>
import ProductThumb from "../components/orders/ProductThumb.vue";
import { ref, onMounted, watch } from "vue";
import { useApp } from "../stores/app.js";
import { service } from "../services/index.js";
import { createRequestSender } from "../services/requests.js";
import { adaptOrder } from "../services/adapters/order.js";
import Icon from "../components/ui/Icon.vue";
const app = useApp(),
  question = ref("Где сейчас заказ?"),
  busy = ref(false),
  error = ref(""),
  sent = ref(false),
  requests = ref([]),
  loading = ref(true),
  hasMoreRequests = ref(false);
const send = createRequestSender(service.createRequest);
async function submit() {
  if (!app.selection) {
    app.open("choose");
    return;
  }
  busy.value = true;
  error.value = "";
  sent.value = false;
  try {
    await send(app.selection.id, "contact_manager", question.value);
    sent.value = true;
    requests.value = await service.requests(app.selection.id, {
      limit: 20,
      offset: 0,
    });
    hasMoreRequests.value = requests.value.length === 20;
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function load() {
  loading.value = true;
  try {
    if (!app.selection) {
      const p = await service.orders({ limit: 20, offset: 0 });
      app.selection = p.items[0] ? adaptOrder(p.items[0]) : null;
    }
    if (app.selection)
      requests.value = await service.requests(app.selection.id, {
        limit: 20,
        offset: 0,
      });
    hasMoreRequests.value = requests.value.length === 20;
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
async function moreRequests() {
  busy.value = true;
  try {
    const p = await service.requests(app.selection.id, {
      limit: 20,
      offset: requests.value.length,
    });
    requests.value.push(...p);
    hasMoreRequests.value = p.length === 20;
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
watch(
  () => app.selection?.id,
  async (id, old, onCleanup) => {
    if (!id) return;
    let valid = true;
    onCleanup(() => (valid = false));
    requests.value = [];
    try {
      const p = await service.requests(id, { limit: 20, offset: 0 });
      if (valid) {
        requests.value = p;
        hasMoreRequests.value = p.length === 20;
      }
    } catch (e) {
      if (valid) error.value = e.message;
    }
  },
);
onMounted(load);
</script>
<template>
  <p v-if="loading" role="status">Загружаем…</p>
  <button v-if="error && !loading" class="button" @click="load">
    Обновить данные
  </button>
  <section class="manager-heading">
    <span class="avatar manager-avatar big">А<i v-if="app.isMock" /></span>
    <h1>{{ app.isMock ? "Анна" : "Менеджер" }}</h1>
    <p>
      {{ app.isMock ? "Ваш менеджер · в сети" : "Обращения по вашему заказу"
      }}<br /><span v-if="app.isMock"
        >Отвечает в среднем за 10 минут, с 10 до 22</span
      >
    </p>
  </section>
  <button class="card row full" @click="app.open('choose')">
    <ProductThumb :name="app.selection?.previewName" :demo="app.isMock" /><span
      class="row-content"
      ><small>Вопрос по заказу</small
      ><strong>{{
        app.selection?.previewName || "Выберите заказ"
      }}</strong></span
    ><small>{{ app.selection?.number }}</small>
  </button>
  <div class="section-label">Быстрый вопрос</div>
  <div class="chips">
    <button
      v-for="q in ['Где сейчас заказ?', 'Можно быстрее?', 'Изменить доставку']"
      :key="q"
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
  <p v-if="sent" class="success" role="status">
    {{
      app.isMock ? "Демонстрация: обращение сохранено." : "Обращение сохранено."
    }}
  </p>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p class="center muted">Обращение сохраняется вместе с номером заказа.</p>
  <button
    class="text-button correction"
    @click="
      app.selection
        ? app.open('correction', { order: app.selection })
        : app.open('choose')
    "
  >
    Нашли ошибку в данных? Сообщить
  </button>
  <div v-if="requests.length" class="card">
    <h3>Ваши обращения</h3>
    <div v-for="r in requests" :key="r.id" class="item">
      <p>{{ r.message || "Просьба связаться" }}</p>
      <small>{{ r.status === "resolved" ? "Закрыто" : "Сохранено" }}</small>
    </div>
  </div>
  <button
    v-if="hasMoreRequests"
    class="button"
    :disabled="busy"
    @click="moreRequests"
  >
    Ещё обращения</button
  ><button v-if="!app.selection" class="button" @click="app.unavailable">
    Общий вопрос менеджеру
  </button>
</template>
