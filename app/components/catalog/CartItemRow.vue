<script setup lang="ts">
import type { CartItem } from "~/types/catalog";
import Icon from "~/components/ui/Icon.vue";
defineProps<{ row: CartItem; fmt: (price: number) => string }>();
defineEmits<{ open: []; decrease: []; increase: [] }>();
</script>
<template>
  <article>
    <img v-if="row.image" :src="row.image" :alt="row.name" /><span
      v-else
      class="icon-tile"
      ><Icon :name="row.icon"
    /></span>
    <div class="cart-row-main">
      <button class="cart-item-name" @click="$emit('open')">
        {{ row.name }}</button
      ><small>{{ row.subtitle }}</small>
      <div class="cart-price-line">
        <strong>{{ fmt(Number(row.price) * row.quantity) }}</strong>
        <div class="quantity">
          <button
            :aria-label="
              (row.quantity === 1 ? 'Удалить ' : 'Уменьшить количество ') +
              row.name
            "
            @click="$emit('decrease')"
          >
            <Icon v-if="row.quantity === 1" name="trash" /><span v-else
              >−</span
            ></button
          ><span>{{ row.quantity }}</span
          ><button
            :aria-label="'Добавить ещё ' + row.name"
            @click="$emit('increase')"
          >
            +
          </button>
        </div>
      </div>
    </div>
  </article>
</template>
