<script setup>
defineProps({ name: { type: String, default: "box" } });
const paths = {
  home: "m3 10 9-7 9 7v10H3Z",
  grid: "M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h6v6h-6z",
  chat: "M4 4h16v13H9l-5 4Z",
  user: "M8 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M4 22c0-9 16-9 16 0",
  box: "m3 7 9-4 9 4v13H3Z M3 7l9 5 9-5 M12 12v8",
  pin: "M12 22s7-7.1 7-13a7 7 0 1 0-14 0c0 5.9 7 13 7 13Z M15 9a3 3 0 1 0-6 0a3 3 0 1 0 6 0",
  truck:
    "M2 5h12v12H2z M14 10h4l4 4v3h-8 M5 17a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M18 17a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
  shield: "m12 2 8 4v7c0 4-8 9-8 9s-8-5-8-9V6Z m-4 10 3 3 5-6",
  copy: "M9 9h12v12H9z M5 15H3V3h12v2",
  link: "m10 14 4-4 M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0 M16 8l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0",
  calendar: "M3 5h18v16H3z M3 10h18 M7 2v6 M17 2v6",
  check: "m4 12 5 5L20 6",
  alert: "M12 7v7 M12 17h.01 M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20",
  arrow: "m9 5 7 7-7 7",
  close: "m5 5 14 14 M19 5 5 19",
  external: "M14 3h7v7 M21 3 11 13 M10 3H3v18h18v-7",
};
</script>
<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name] || paths.box" />
  </svg>
</template>
