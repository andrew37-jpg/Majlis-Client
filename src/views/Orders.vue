<script setup>
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useApp } from "../stores/app.js";
import { service } from "../services/index.js";
import { adaptOrder } from "../services/adapters/order.js";
import { useResource } from "../composables/useResource.js";
import OrderRows from "../components/orders/OrderRows.vue";
import ResourceState from "../components/ui/ResourceState.vue";
const app = useApp(),
  router = useRouter(),
  rows = ref([]),
  offset = ref(0),
  statuses = ref([]),
  counts = ref(null);
const { data, error, loading, load } = useResource(
  async (signal, append = false) => {
    const page = await service.orders(
      {
        scope: app.scope,
        q: app.q,
        status: app.status,
        limit: 20,
        offset: append ? offset.value : 0,
      },
      signal,
    );
    return { ...page, append };
  },
);
watch(data, (v) => {
  if (v) {
    rows.value = v.append
      ? [...rows.value, ...v.items.map(adaptOrder)]
      : v.items.map(adaptOrder);
    offset.value = rows.value.length;
  }
});
watch(
  () => [app.scope, app.q, app.status, app.scenario],
  () => {
    rows.value = [];
    load();
  },
  { immediate: true },
);
service
  .statuses()
  .then((v) => (statuses.value = v))
  .catch((e) => app.notify(e.message));
service
  .summary()
  .then((v) => (counts.value = v))
  .catch((e) => app.notify(e.message));
</script>
<template>
  <h1 class="page-title">Заказы</h1>
  <div class="tabs">
    <button
      v-for="[value, label] in [
        ['all', 'Все'],
        ['active', 'Активные'],
        ['completed', 'Завершённые'],
      ]"
      :key="value"
      :class="{ selected: app.scope === value }"
      @click="app.scope = value"
    >
      {{ label }}
      <small>{{ counts?.[value === "all" ? "total" : value] }}</small>
    </button>
  </div>
  <label class="field"
    >Поиск<input
      v-model="app.q"
      maxlength="100"
      placeholder="Номер или название товара" /></label
  ><label class="field"
    >Этап<select v-model="app.status">
      <option value="">Все этапы</option>
      <option v-for="s in statuses" :key="s.code" :value="s.code">
        {{ s.name }}
      </option>
    </select></label
  ><ResourceState
    :loading="loading && !rows.length"
    :error="error"
    :empty="!loading && !rows.length"
    @retry="load"
    ><OrderRows
      :orders="rows"
      @select="(o) => router.push('/orders/' + o.id)"
    /><button
      v-if="data?.hasMore"
      class="button"
      :disabled="loading"
      @click="load(true)"
    >
      {{ loading ? "Загружаем…" : "Показать ещё" }}
    </button></ResourceState
  >
</template>
