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
        <filter :id="prismId" x="0%" y="0%" width="100%" height="100%" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
          <feFlood flood-color="#808000" result="flat" />
          <feImage v-for="(map, i) in lensMaps" :key="i" :href="map" :result="'zone'+i"
            x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
          <feMerge result="normals">
            <feMergeNode in="flat" /><feMergeNode in="zone0" />
            <feMergeNode in="zone1" /><feMergeNode in="zone2" />
          </feMerge>
          <feDisplacementMap in="SourceGraphic" in2="normals" xChannelSelector="R" yChannelSelector="G" scale="0" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0" result="soft" />

          <!-- Dispersion follows the gradient of a real stroke. Keep the coverage
               of the softened stroke so a second coloured outline cannot appear. -->
          <feDisplacementMap in="soft" in2="normals" xChannelSelector="R" yChannelSelector="G" scale="0" result="dispersed" />
          <feComposite in="soft" in2="dispersed" operator="arithmetic" k2="1.8" k3="-1.8" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 .55  0 0 0 0 .77  0 0 0 .9 0" result="warm" />
          <feComposite in="dispersed" in2="soft" operator="arithmetic" k2="1.8" k3="-1.8" />
          <feColorMatrix values="0 0 0 0 .43  0 0 0 0 1  0 0 0 0 .81  0 0 0 .9 0" result="cool" />
          <feComposite in="warm" in2="soft" operator="atop" result="warmInk" />
          <feComposite in="cool" in2="warmInk" operator="atop" result="edgeInk" />

          <!-- Blend sharp and soft samples with complementary weights. -->
          <feColorMatrix in="normals" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="bevel" />
          <feComposite in="edgeInk" in2="bevel" operator="in" result="frostedEdge" />
          <feComposite in="bent" in2="bevel" operator="out" />
          <feComposite in2="frostedEdge" operator="arithmetic" k2="1" k3="1" />
        </filter>
      </defs>
    </svg>
    <div ref="lens" class="glass-lens" :style="{ '--glass-prism': `url(#${prismId})` }" aria-hidden="true" inert>
      <div class="glass-optics" />
    </div>
    <NuxtLink
      v-for="[to, icon, label] in items"
      :key="to"
      :to="to"
      :class="{ active: $route.path === to }"
      ><span class="glass-ink"><NavGlyph :name="icon" /><span>{{ label }}</span></span></NuxtLink
    >
  </nav>
</template>

<style src="./glass-nav.css"></style>
