<script setup lang="ts">
import { REGION_NOTE, type DeliveryArea } from "~/services/delivery-geography";
defineProps<{ detected: DeliveryArea; area: DeliveryArea }>();
const inRegion = defineModel<boolean>("inRegion", { required: true });
const regionalCdek = defineModel<boolean>("regionalCdek", { required: true });
</script>
<template>
  <label v-if="detected === 'other'" class="area-choice">
    <input v-model="inRegion" type="checkbox" /> Мой адрес в Московской области
  </label>
  <template v-if="area === 'region'">
    <p class="muted">{{ REGION_NOTE }}</p>
    <slot />
    <label class="area-choice">
      <input v-model="regionalCdek" type="checkbox" /> Менеджер предложил
      доставку СДЭК
    </label>
  </template>
</template>
<style scoped>
.area-choice {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
</style>
