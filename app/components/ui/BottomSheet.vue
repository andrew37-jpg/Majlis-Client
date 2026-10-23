<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from "vue";
import Icon from "./Icon.vue";
const props = defineProps({
  title: String,
  dirty: Boolean,
  busy: Boolean,
  swipe: Boolean,
});
const emit = defineEmits(["close"]);
const panel = ref(null),
  confirm = ref(false);
let previous, overflow, swipeStart;
function touchStart(e) {
  if (props.swipe) swipeStart = e.touches[0]?.clientY;
}
function touchEnd(e) {
  const end = e.changedTouches[0]?.clientY;
  if (swipeStart != null && end - swipeStart > 60) close();
  swipeStart = null;
}
function close() {
  if (props.busy) return;
  if (props.dirty) confirm.value = true;
  else emit("close");
}
function key(e) {
  if (e.key === "Escape") {
    e.preventDefault();
    close();
  }
  if (e.key === "Tab") {
    const nodes = [
      ...panel.value.querySelectorAll("button,input,textarea,select,a[href]"),
    ].filter((n) => !n.disabled && n.offsetParent !== null);
    const first = nodes[0],
      last = nodes.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }
}
onMounted(async () => {
  previous = document.activeElement;
  overflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  await nextTick();
  panel.value?.focus();
  document.addEventListener("keydown", key);
  window.addEventListener("majlis:close-sheet", close);
});
onBeforeUnmount(() => {
  document.body.style.overflow = overflow;
  document.removeEventListener("keydown", key);
  window.removeEventListener("majlis:close-sheet", close);
  previous?.focus();
});
</script>
<template>
  <Teleport to="body"
    ><div class="sheet-overlay" @click.self="close">
      <section
        ref="panel"
        tabindex="-1"
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
      >
        <div
          class="handle"
          @touchstart.passive="touchStart"
          @touchend.passive="touchEnd"
        />
        <button
          class="sheet-close icon-button"
          aria-label="Закрыть"
          :disabled="busy"
          @click="close"
        >
          <Icon name="close" />
        </button>
        <h2 id="sheet-title">{{ title }}</h2>
        <template v-if="confirm"
          ><p>Закрыть и потерять введённые данные?</p>
          <button class="button primary" @click="confirm = false">
            Продолжить заполнение</button
          ><button class="button" @click="emit('close')">
            Закрыть без сохранения
          </button></template
        ><slot v-else />
      </section></div
  ></Teleport>
</template>
