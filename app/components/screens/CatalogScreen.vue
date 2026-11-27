<script setup lang="ts">
import type { PropType } from "vue";
import type { CatalogProps } from "~/types/catalog";
import CatalogExperience from "~/components/catalog/CatalogExperience.vue";
import { useService } from "~/composables/useService.ts";
import { useApp } from "~/stores/app";
const app = useApp();
const props = defineProps({ catalog: Object as PropType<Partial<CatalogProps>> });
const { service } = useService();
</script>
<template>
  <CatalogExperience
    v-bind="props.catalog || { remoteSource: service, sessionView: app.tabViews.catalog }"
    @question="app.open('choose', { productQuestion: $event })"
  />
</template>
