<script setup>
import CatalogExperience from "~/components/catalog/CatalogExperience.vue";
import { useService } from "~/composables/useService.js";
const props = defineProps({ catalog: Object });
const { service } = useService();
</script>
<template>
  <CatalogExperience v-bind="props.catalog || { remoteSource: service }" />
</template>
