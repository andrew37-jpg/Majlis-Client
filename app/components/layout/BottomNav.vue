<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { mountGlassNav } from "./glass-nav.ts";
import { useHaptics } from "~/stores/haptics.ts";
import Icon from "../ui/Icon.vue";
const items: [string,string,string][] = [
  ["/", "home", "Главная"],
  ["/catalog", "grid", "Каталог"],
  ["/chats", "chat", "Чаты"],
  ["/profile", "user", "Профиль"],
];
const nav=ref<HTMLElement | null>(null), lens=ref<HTMLElement | null>(null), route=useRoute(), router=useRouter();
const haptics=useHaptics();
let glass: ReturnType<typeof mountGlassNav> | undefined;
const index=()=>Math.max(0,items.findIndex(([path])=>path === '/' ? route.path === '/' : route.path.startsWith(path)));
onMounted(()=>{glass=mountGlassNav(nav.value!,lens.value!,(i)=>router.push(items[i]![0]));glass.select(index(),true)});
watch(()=>route.path,(path, previous)=>{glass?.select(index());if(items.some(([to])=>to===path)&&path!==previous)haptics.play();});
onBeforeUnmount(()=>glass?.destroy());
</script>
<template>
  <nav ref="nav" class="bottom-nav liquid-nav" aria-label="Главная навигация">
    <div ref="lens" class="glass-lens" aria-hidden="true"><div class="glass-optics" /></div>
    <NuxtLink
      v-for="[to, icon, label] in items"
      :key="to"
      :to="to"
      :class="{ active: $route.path === to }"
      ><Icon :name="icon" /><span>{{ label }}</span></NuxtLink
    >
  </nav>
</template>

<style src="./glass-nav.css"></style>
