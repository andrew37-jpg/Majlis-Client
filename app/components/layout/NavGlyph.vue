<script setup lang="ts">
import { useId } from "vue";
import Icon from "../ui/Icon.vue";

defineProps<{ name: string }>();
const glyphId = "nav-glyph-" + useId();
const timing = {
  begin: "indefinite",
  dur: "0.42s",
  calcMode: "spline",
  keyTimes: "0;.34;1",
  keySplines: ".28 0 .3 1;.2 .75 .22 1",
} as const;
const tileOffsets = ["2.4 2.4", "-2.4 2.4", "2.4 -2.4", "-2.4 -2.4"];
</script>

<template>
  <Icon :name="name" v-slot="{ path }">
    <!-- The link and the moving lens both draw this same animated geometry. -->
    <defs>
      <g :id="glyphId">
        <template v-if="name === 'grid'">
          <path v-for="(tile, i) in path.split(/\s+(?=M)/)" :key="i" :d="tile">
            <animateTransform
              v-bind="timing"
              attributeName="transform"
              type="translate"
              :keyTimes="`0;${0.3 + i * 0.04};1`"
              :values="`0 0;${tileOffsets[i]};0 0`"
            />
          </path>
        </template>
        <path v-else :d="path">
          <animate
            v-if="name === 'home'"
            v-bind="timing"
            attributeName="d"
            :values="`${path};m3 12 9-5 9 5v8H3Z;${path}`"
          />
          <animate
            v-else-if="name === 'user'"
            v-bind="timing"
            attributeName="d"
            :values="`${path};M10 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M6 22c0-7 12-7 12 0;${path}`"
          />
          <animate
            v-else
            v-bind="timing"
            attributeName="d"
            :values="`${path};M3 3h18v14H9l-6 4Z;${path}`"
          />
        </path>
        <g v-if="name === 'chat'" fill="currentColor" stroke="none">
          <circle
            v-for="(cx, i) in [8, 12, 16]"
            :key="cx"
            :cx="cx"
            cy="10.5"
            r="1.15"
            opacity="0"
          >
            <animate
              attributeName="opacity"
              begin="indefinite"
              dur="0.48s"
              :keyTimes="`0;${0.05 + i * 0.1};${0.24 + i * 0.1};.72;1`"
              values="0;0;1;1;0"
            />
          </circle>
        </g>
      </g>
    </defs>
    <use :href="'#' + glyphId" />
  </Icon>
</template>
