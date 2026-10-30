<script setup lang="ts">
import SessionGate from "~/components/SessionGate.vue";
import ChatsScreen from "~/components/screens/ChatsScreen.vue";
</script>
<template>
  <SessionGate><ChatsScreen /></SessionGate>
</template>
