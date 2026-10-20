<script setup>
import ProductThumb from "./ProductThumb.vue";
import Icon from "../ui/Icon.vue";
import { dateRange, money } from "../../services/adapters/order.js";
defineProps({ orders: Array });
defineEmits(["select"]);
</script>
<template>
  <div class="card rows">
    <button
      v-for="o in orders"
      :key="o.id"
      class="row"
      @click="$emit('select', o)"
    >
      <ProductThumb :name="o.previewName" :demo="!!o._demo" /><span
        class="row-content"
        ><strong>{{ o.previewName || o.number }}</strong
        ><small>{{ o.statusName }} · {{ o.number }}</small></span
      ><b class="row-value">{{
        o.isCompleted ? o.statusName : dateRange(o.expectedFrom, o.expectedTo)
      }}</b>
    </button>
  </div>
</template>
