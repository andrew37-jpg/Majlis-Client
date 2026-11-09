<script setup lang="ts">
defineProps({ name: { type: String, default: "box" } });
const paths: Record<string,string> = {
  bag: "M4 7h16l-2 14H6Z M8 7V5a4 4 0 0 1 8 0v2",
  trash: "M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  up: "M12 20V4 M5 11l7-7 7 7",
  image:
    "M4 4h16v16H4Z M4 17l5-5 4 4 3-3 4 4 M10 8a2 2 0 1 0-4 0a2 2 0 1 0 4 0",
  plus: "M12 5v14 M5 12h14",
  send: "m2 10 20-8-8 20-3-9-9-3Z M11 13 22 2",
  search: "M20 20l-5-5 M17 10a7 7 0 1 0-14 0a7 7 0 1 0 14 0",
  case: "M8 2h8a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z M9 5h6v5H9z M15 16a3 3 0 1 0-6 0a3 3 0 1 0 6 0",
  glass:
    "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M8 10l7-7 M8 15l8-8",
  plug: "M8 2v6 M16 2v6 M6 8h12a2 2 0 0 1 2 2v10H4V10a2 2 0 0 1 2-2Z M12 13v4",
  document: "M6 2h8l4 4v16H6Z M14 2v5h4 M9 11h6 M9 15h6",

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
  lock: "M5 10h14v11H5z M8 10V6a4 4 0 0 1 8 0v4",
  phone: "M7 2h10v20H7z M11 18h2",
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
    <slot :path="paths[name] || paths.box || ''"><path :d="paths[name] || paths.box" /></slot>
  </svg>
</template>
