<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick, useId } from "vue";
import Icon from "./Icon.vue";
const props = defineProps({
  title: String,
  dirty: Boolean,
  busy: Boolean,
  swipe: Boolean,
  variant: String,
});
const emit = defineEmits(["close"]);
const titleId = `sheet-title-${useId()}`;
const panel = ref(null),
  confirm = ref(false);
let previous, bodyStyle, scrollPosition, swipeStart;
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
  scrollPosition = { x: window.scrollX, y: window.scrollY };
  bodyStyle = Object.fromEntries(
    ["overflow", "position", "top", "left", "width"].map((key) => [
      key,
      document.body.style[key],
    ]),
  );
  // Fixed body also locks background scrolling in mobile Safari / Telegram WebView.
  Object.assign(document.body.style, {
    overflow: "hidden",
    position: "fixed",
    top: `-${scrollPosition.y}px`,
    left: `-${scrollPosition.x}px`,
    width: "100%",
  });
  await nextTick();
  panel.value?.focus({ preventScroll: true });
  document.addEventListener("keydown", key);
  window.addEventListener("majlis:close-sheet", close);
});
onBeforeUnmount(() => {
  if (bodyStyle) Object.assign(document.body.style, bodyStyle);
  if (scrollPosition) window.scrollTo(scrollPosition.x, scrollPosition.y);
  document.removeEventListener("keydown", key);
  window.removeEventListener("majlis:close-sheet", close);
  if (previous?.isConnected) previous.focus({ preventScroll: true });
});
</script>
<template>
  <Teleport to="body"
    ><Transition name="buyer-sheet" appear
      ><div class="sheet-overlay" @click.self="close">
        <section
          ref="panel"
          tabindex="-1"
          class="sheet"
          :class="{ 'checkout-sheet': variant === 'checkout' }"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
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
          <h2 :id="titleId">{{ title }}</h2>
          <template v-if="confirm"
            ><p>Закрыть и потерять введённые данные?</p>
            <button class="button primary" @click="confirm = false">
              Продолжить заполнение</button
            ><button class="button" @click="emit('close')">
              Закрыть без сохранения
            </button></template
          ><slot v-else />
        </section></div></Transition
  ></Teleport>
</template>
<style scoped>
.checkout-sheet {
  font-family: var(--font);
  padding: 18px 18px
    calc(22px + max(var(--safe-bottom), env(safe-area-inset-bottom)));
  border-radius: 32px 32px 24px 24px;
  background: #101225;
  max-height: calc(var(--viewport-height) - 24px);
  overscroll-behavior: contain;
}
.checkout-sheet h2 {
  font-family: var(--heading);
  font-weight: 500;
  font-size: 22px;
  line-height: 1.05;
  letter-spacing: -0.045em;
}
.buyer-sheet-enter-active,
.buyer-sheet-leave-active {
  transition: opacity 250ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.buyer-sheet-enter-active .sheet,
.buyer-sheet-leave-active .sheet {
  transition: transform 250ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.buyer-sheet-enter-from,
.buyer-sheet-leave-to {
  opacity: 0;
}
.buyer-sheet-enter-from .sheet,
.buyer-sheet-leave-to .sheet {
  transform: translateY(48px);
}
@media (prefers-reduced-motion: reduce) {
  .buyer-sheet-enter-active,
  .buyer-sheet-leave-active,
  .buyer-sheet-enter-active .sheet,
  .buyer-sheet-leave-active .sheet {
    transition: none;
  }
}
</style>
