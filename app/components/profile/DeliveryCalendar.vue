<script setup lang="ts">
defineProps<{
  title: string;
  days: {
    n: number;
    iso: string;
    current: boolean;
    today: boolean;
    delivery?: boolean;
  }[];
  hasMore?: boolean;
}>();
defineEmits<{ shift: [delta: number]; select: [iso: string] }>();
</script>
<template>
  <div class="card calendar">
    <div class="calendar-heading">
      <h3>{{ title }}</h3>
      <small>поступления</small>
      <button
        class="text-button"
        aria-label="Предыдущий месяц"
        @click="$emit('shift', -1)"
      >
        ‹
      </button>
      <button
        class="text-button"
        aria-label="Следующий месяц"
        @click="$emit('shift', 1)"
      >
        ›
      </button>
    </div>
    <div class="calendar-grid">
      <small v-for="d in ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']" :key="d">{{
        d
      }}</small>
      <button
        v-for="d in days"
        :key="d.iso"
        :class="{
          muted: !d.current,
          delivery: d.delivery,
          today: d.today,
        }"
        :aria-label="d.iso"
        @click="$emit('select', d.iso)"
      >
        {{ d.n }}
      </button>
    </div>
    <small class="calendar-legend"
      ><i aria-hidden="true" /> сегодня<span
        v-if="days.some((d) => d.delivery)"
      >
        · выделены ожидаемые поступления в Москву</span
      ></small
    >
    <p v-if="hasMore !== false" class="muted">
      Показаны даты первых 100 активных заказов.
    </p>
  </div>
</template>
<style scoped lang="scss" src="./profile.scss"></style>
