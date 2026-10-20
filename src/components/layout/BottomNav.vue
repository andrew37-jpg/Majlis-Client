<script setup>
import Icon from "../ui/Icon.vue";
const items = [
  ["/", "home", "Главная"],
  ["/catalog", "grid", "Каталог"],
  ["/manager", "chat", "Менеджер"],
  ["/profile", "user", "Профиль"],
];
</script>
<template>
  <nav class="bottom-nav" aria-label="Главная навигация">
    <RouterLink
      v-for="[to, icon, label] in items"
      :key="to"
      :to="to"
      :class="{ active: $route.path === to }"
      ><Icon :name="icon" /><span>{{ label }}</span></RouterLink
    >
  </nav>
</template>
