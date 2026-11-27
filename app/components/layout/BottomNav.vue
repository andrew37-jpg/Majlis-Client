<script setup lang="ts">
import { ref, useId, onMounted, onBeforeUnmount, watch } from "vue";
import { useRoute, useRouter } from "#imports";
import { mountGlassNav } from "./glass-nav.ts";
import { useHaptics } from "~/stores/haptics.ts";
import { lensMaps } from "./lens-map.ts";
import NavGlyph from "./NavGlyph.vue";
const items: [string,string,string][] = [
  ["/", "home", "Главная"],
  ["/catalog", "grid", "Каталог"],
  ["/chats", "chat", "Чаты"],
  ["/profile", "user", "Профиль"],
];
const nav=ref<HTMLElement | null>(null), lens=ref<HTMLElement | null>(null), route=useRoute(), router=useRouter();
const haptics=useHaptics();
const prismId = "nav-prism-" + useId();
let glass: ReturnType<typeof mountGlassNav> | undefined;
const index=()=>Math.max(0,items.findIndex(([path])=>path === '/' ? route.path === '/' : route.path.startsWith(path)));
onMounted(()=>{glass=mountGlassNav(nav.value!,lens.value!,index(),(i) => {
  const path = items[i]![0];
  if (route.fullPath !== path) return router.push(path);
})});
watch(()=>route.path,(path, previous)=>{glass?.sync(index());if(items.some(([to])=>to===path)&&path!==previous)haptics.play();});
onBeforeUnmount(()=>glass?.destroy());
</script>
<template>
  <nav ref="nav" class="bottom-nav liquid-nav" aria-label="Главная навигация">
    <svg class="glass-filter-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter :id="prismId" x="-5%" y="-15%" width="110%" height="130%" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
          <feImage v-for="(map, i) in lensMaps" :key="i" :href="map" :result="'zone'+i"
            x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
          <feMerge result="surface">
            <feMergeNode in="zone0" /><feMergeNode in="zone1" /><feMergeNode in="zone2" />
          </feMerge>

          <!-- Warp the original ink once. Neutral grey leaves its geometry intact. -->
          <feFlood flood-color="#808080" result="flat" />
          <feMerge result="map"><feMergeNode in="flat" /><feMergeNode in="surface" /></feMerge>
          <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" scale="0" result="bent" />

          <feFlood flood-color="#b5b8c7" />
          <feComposite in2="surface" operator="out" />
          <feComposite in2="bent" operator="atop" result="ink" />
          <feColorMatrix in="surface" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="bevel" />
          <feGaussianBlur in="ink" stdDeviation="0" />
          <feComposite in2="bevel" operator="in" result="softEdge" />
          <feComposite in="ink" in2="bevel" operator="out" />
          <feComposite in2="softEdge" operator="arithmetic" k2="1" k3="1" />
        </filter>
      </defs>
    </svg>
    <div ref="lens" class="glass-lens" aria-hidden="true" inert />
    <div class="glass-links" :style="{ '--glass-prism': `url(#${prismId})` }">
      <NuxtLink
        v-for="[to, icon, label] in items"
        :key="to"
        :to="to"
        :class="{ active: $route.path === to }"
        ><span class="glass-ink"><NavGlyph :name="icon" /><span>{{ label }}</span></span></NuxtLink
      >
    </div>
  </nav>
</template>

<style lang="scss" src="./glass-nav.scss"></style>
