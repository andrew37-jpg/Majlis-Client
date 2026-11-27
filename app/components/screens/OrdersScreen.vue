<script setup lang="ts">
import { useRouter } from "#imports";
import { useApp } from "~/stores/app.ts";
import { useService } from "~/composables/useService.ts";
import { useOrders } from "~/composables/useOrders.ts";
import OrderRows from "~/components/orders/OrderRows.vue";
import ResourceState from "~/components/ui/ResourceState.vue";
const app = useApp(), router = useRouter();
const { service } = useService();
const { rows, statuses, counts, data, error, loading, load, retry,
  metadataError, metadataLoading, loadMetadata } = useOrders(app, service);
</script>
<template>
  <h1 class="page-title">Заказы</h1>
  <div v-if="metadataError" role="alert" class="card">
    <p>{{ metadataError }}</p>
    <button class="button" :disabled="metadataLoading" @click="loadMetadata()">
      Обновить счётчики
    </button>
  </div>
  <div class="tabs">
    <button
      v-for="[value, label] in [
        ['all', 'Все'],
        ['active', 'Активные'],
        ['completed', 'Завершённые'],
      ] as const"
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
  >
  <div class="field">
    <span id="order-stage-label">Этап</span>
    <button type="button" class="stage-trigger" aria-labelledby="order-stage-label order-stage-value" aria-haspopup="dialog" :aria-expanded="app.sheet?.type === 'orderStages'" @click="app.open('orderStages', { statuses })">
      <span id="order-stage-value">{{ statuses.find(s => s.code === app.status)?.name || 'Все этапы' }}</span><span aria-hidden="true">⌄</span>
    </button>
  </div>
  <ResourceState
    :loading="loading && !rows.length"
    :error="error"
    :empty="!!data && !loading && !rows.length"
    @retry="retry"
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

<style scoped>
.stage-trigger { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; min-height: 50px; padding: 14px 16px; border: 1px solid #ffffff12; border-radius: 18px; background: #ffffff10; color: inherit; text-align: left; font: inherit; }
.stage-trigger span:first-child { min-width: 0; overflow-wrap: anywhere; }
</style>
