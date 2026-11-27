<script setup lang="ts">
import UiSwitch from "~/components/ui/UiSwitch.vue";
defineProps<{
  available: boolean;
  statuses?: boolean;
  haptics: { description: string; enabled: boolean; supported: boolean };
}>();
defineEmits<{ statuses: []; haptics: []; unavailable: [] }>();
</script>
<template>
  <div class="card profile-settings">
    <div class="row">
      <span class="row-content"
        ><strong>Статусы в чат бота</strong
        ><small>{{
          available
            ? "оплата, этапы, срок, трек, отмена"
            : "Настройка пока недоступна"
        }}</small></span
      >
      <UiSwitch
        v-if="available"
        class="switch"
        :class="{ on: statuses }"
        aria-label="Статусы в чат бота"
        :checked="statuses"
        @click="$emit('statuses')"
      /><button
        v-else
        type="button"
        class="switch unavailable-switch"
        aria-label="Статусы в чат бота: узнать о доступности"
        @click="$emit('unavailable')"
      />
    </div>
    <div class="row">
      <span class="row-content"
        ><strong>Вибрация</strong><small>{{ haptics.description }}</small></span
      >
      <UiSwitch
        type="button"
        class="switch"
        :class="{ on: haptics.enabled }"
        aria-label="Вибрация"
        :checked="haptics.enabled"
        :disabled="!haptics.supported"
        @click="$emit('haptics')"
      />
    </div>
  </div>
</template>
<style scoped lang="scss" src="./profile.scss"></style>
