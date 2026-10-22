<script setup>
import { ref, watch, onScopeDispose } from "vue";
import { useRouter } from "#imports";
import { useApp } from "~/stores/app.js";
import { useService } from "~/composables/useService.js";
const { service } = useService();
import { adaptOrder } from "~/services/adapters/order.js";
import { useResource } from "~/composables/useResource.js";
import OrderRows from "~/components/orders/OrderRows.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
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
        offset: append === true ? offset.value : 0,
      },
      signal,
    );
    return { ...page, append: append === true };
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
let searchTimer;
onScopeDispose(() => clearTimeout(searchTimer));
watch(
  () => [app.scope, app.q, app.status],
  () => {
    rows.value = [];
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => load(), app.q ? 250 : 0);
  },
  { immediate: true },
);
const {
  data: metadata,
  error: metadataError,
  loading: metadataLoading,
  load: loadMetadata,
} = useResource(async (signal) => {
  const [statuses, counts] = await Promise.all([
    service.statuses(signal),
    service.summary(signal),
  ]);
  return { statuses, counts };
});
watch(metadata, (v) => {
  if (v) {
    statuses.value = v.statuses;
    counts.value = v.counts;
  }
});
loadMetadata();
</script>
<template>
  <h1 class="page-title">Заказы</h1>
  <div v-if="metadataError" role="alert" class="card">
    <p>{{ metadataError }}</p>
    <button class="button" :disabled="metadataLoading" @click="loadMetadata()">
      Обновить счётчики и этапы
    </button>
  </div>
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
      <small>{{ counts?.[value === "all" ? "total" : value] ?? "—" }}</small>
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
    :empty="!!data && !loading && !rows.length"
    @retry="load(false)"
    ><OrderRows
      :orders="rows"
      @select="(o) => router.push('/orders/' + o.id)"
    />
    <p v-if="data && data.hasMore === null" class="muted">
      Сервер не передал сведения о следующей странице.
    </p>
    <button
      v-if="data?.hasMore"
      class="button"
      :disabled="loading"
      @click="load(true)"
    >
      {{ loading ? "Загружаем…" : "Показать ещё" }}
    </button></ResourceState
  >
</template>
