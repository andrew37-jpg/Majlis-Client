<script setup lang="ts">
defineProps<{ checked?: boolean }>();
</script>
<template>
  <button
    class="switch"
    :class="{ on: checked }"
    role="switch"
    :aria-checked="checked"
  />
</template>
