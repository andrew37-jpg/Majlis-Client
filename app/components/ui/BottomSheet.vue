<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, nextTick, useId } from "vue";
import Icon from "./Icon.vue";
const props = defineProps({
  title: String,
  dirty: Boolean,
  busy: Boolean,
  swipe: Boolean,
  variant: String,
});
const emit = defineEmits<{ close: [] }>();
const titleId = `sheet-title-${useId()}`;
const panel = ref<HTMLElement | null>(null),
  confirm = ref(false);
const continueButton = ref<HTMLButtonElement | null>(null);
let previous: HTMLElement | null,
  draftFocus: HTMLElement | null,
  bodyStyle: Record<string, string> | undefined,
  scrollPosition: { x: number; y: number } | undefined,
  swipeStart: number | null | undefined,
  disposed = false;
function focusable() {
  return [
    ...(panel.value?.querySelectorAll<HTMLElement>(
      'button,input,textarea,select,a[href],[tabindex],[contenteditable="true"]',
    ) || []),
  ].filter(
    (n) =>
      n.tabIndex >= 0 &&
      !n.matches(":disabled") &&
      !n.closest("[inert],[hidden]") &&
      n.getClientRects().length &&
      getComputedStyle(n).visibility !== "hidden",
  );
}
function keepFocus(e: FocusEvent) {
  if (panel.value && !panel.value.contains(e.target as Node))
    (focusable()[0] || panel.value).focus({ preventScroll: true });
}
watch(confirm, async (value) => {
  await nextTick();
  if (disposed) return;
  if (value) continueButton.value?.focus({ preventScroll: true });
  else if (draftFocus?.isConnected) draftFocus.focus({ preventScroll: true });
  else panel.value?.focus({ preventScroll: true });
});
function touchStart(e: TouchEvent) {
  if (props.swipe) swipeStart = e.touches[0]?.clientY;
}
function touchEnd(e: TouchEvent) {
  const end = e.changedTouches[0]?.clientY;
  if (swipeStart != null && (end ?? NaN) - swipeStart > 60) close();
  swipeStart = null;
}
function close() {
  if (props.busy) return;
  if (props.dirty) {
    if (!confirm.value)
      draftFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    confirm.value = true;
  } else emit("close");
}
function discard() {
  if (!props.busy) emit("close");
}
function key(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.preventDefault();
    if (confirm.value && !props.busy) confirm.value = false;
    else close();
  }
  if (e.key === "Tab") {
    const nodes = focusable();
    const first = nodes[0],
      last = nodes.at(-1);
    if (!first) {
      e.preventDefault();
      panel.value?.focus({ preventScroll: true });
    } else if (
      document.activeElement === panel.value ||
      !panel.value?.contains(document.activeElement)
    ) {
      e.preventDefault();
      (e.shiftKey ? last : first)!.focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }
}
onMounted(async () => {
  previous =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  scrollPosition = { x: window.scrollX, y: window.scrollY };
  bodyStyle = Object.fromEntries(
    (["overflow", "position", "top", "left", "width"] as const).map((key) => [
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
  if (disposed) return;
  panel.value?.focus({ preventScroll: true });
  document.addEventListener("keydown", key);
  document.addEventListener("focusin", keepFocus);
  window.addEventListener("majlis:close-sheet", close);
});
onBeforeUnmount(() => {
  disposed = true;
  if (bodyStyle) Object.assign(document.body.style, bodyStyle);
  if (scrollPosition) window.scrollTo(scrollPosition.x, scrollPosition.y);
  document.removeEventListener("keydown", key);
  document.removeEventListener("focusin", keepFocus);
  window.removeEventListener("majlis:close-sheet", close);
  // The parent removes inert from the opener in the same render cycle.
  nextTick(() => {
    if (previous?.isConnected && !previous.closest("[inert]"))
      previous.focus({ preventScroll: true });
  });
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
          :class="{
            'stages-sheet': variant === 'stages',
            'about-sheet': variant === 'about',
            'checkout-sheet': variant === 'checkout',
            'avito-sheet': variant === 'avito',
            'reference-sheet': variant === 'reference',
          }"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title ? titleId : undefined"
          :aria-label="!title ? 'Подробности' : undefined"
        >
          <div
            class="handle"
            @touchstart.passive="touchStart"
            @touchend.passive="touchEnd"
          />
          <button
            v-if="variant !== 'about'"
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
            <button
              ref="continueButton"
              class="button primary"
              :disabled="busy"
              @click="confirm = false"
            >
              Продолжить заполнение</button
            ><button class="button" :disabled="busy" @click="discard">
              Закрыть без сохранения
            </button></template
          >
          <div v-show="!confirm" class="sheet-content"><slot /></div>
        </section></div></Transition
  ></Teleport>
</template>
<style scoped>
.sheet-content {
  display: contents;
}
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

/* Variant rules: keep cascade order explicit. */

.sheet.reference-sheet {
  font-family: var(--font);
  padding: 33px 18px
    calc(42px + max(var(--safe-bottom), env(safe-area-inset-bottom)));
  margin: 0 10px 10px;
  width: calc(100% - 20px);
  max-width: 410px;
  border-radius: 40px;
  background: rgba(16, 18, 37, 0.94);
  backdrop-filter: none;
  box-shadow: none;
}
.reference-sheet h2 {
  font: 500 24px/1.1 var(--heading);
  letter-spacing: -0.055em;
  padding: 0;
  margin: 0 0 6px;
}
.reference-sheet .handle {
  top: 10px;
  width: 39px;
  height: 5px;
  left: calc(50% - 19.5px);
  background: #656677;
}
.reference-sheet .sheet-close {
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.reference-sheet .sheet-close:focus-visible {
  clip-path: none;
  width: 28px;
  height: 28px;
  background: #25263b;
  border-radius: 50%;
  z-index: 2;
}

/* Variant rules: keep cascade order explicit. */

:global(body:has(.reference-sheet) main.app-sheet-depth) {
  transform: none;
  filter: none;
}
:global(.sheet-overlay:has(.reference-sheet)) {
  background: rgba(0, 0, 0, 0.45);
}

/* Variant rules: keep cascade order explicit. */

/* Variant rules: keep cascade order explicit. */

.sheet.about-sheet {
  width: min(100%, 420px);
  padding: 12px 15px
    calc(24px + max(var(--safe-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: #101225;
  border: 0;
  border-radius: var(--radius-sheet);
}
.sheet.about-sheet .handle {
  position: static;
  flex-shrink: 0;
  transform: none;
  width: 40px;
  height: 5px;
  margin: 0 auto 16px;
  border-radius: 8px;
  background: #505366;
}
.sheet.about-sheet h2 {
  font-family: var(--heading);
  font-size: 23px;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: -0.055em;
  margin: 0 0 14px;
  padding: 0;
}
.sheet.about-sheet :deep(.card) {
  background: #0c0f22;
  border: 0;
  box-shadow: none;
  border-radius: 26px;
  padding: 0 16px;
}
.sheet.about-sheet :deep(.item) {
  padding: 14px 0;
  border: 0;
  border-bottom: 1px solid #ffffff16;
}
.sheet.about-sheet :deep(.item:last-child) {
  border-bottom: 0;
}
.sheet.about-sheet :deep(.item strong) {
  font-family: var(--font);
  font-size: 16px;
  font-weight: 500;
  line-height: 1.3;
}
.sheet.about-sheet :deep(.item p) {
  font-family: var(--font);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.45;
  color: #90919f;
  margin: 4px 0 0;
}
.sheet.about-sheet :deep(.sheet-content > .button) {
  width: 100%;
  min-height: 58px;
  margin-top: 8px;
  padding: 16px;
  border: 0;
  border-radius: 30px;
  background: #232638;
  color: white;
  font:
    600 16px Onest,
    sans-serif;
}

/* Variant rules: keep cascade order explicit. */

.sheet.stages-sheet {
  width: min(100%, 440px);
  max-height: min(
    78dvh,
    calc(
      var(--viewport-height, 100dvh) -
        max(var(--safe-top, 0px), env(safe-area-inset-top, 0px)) - 24px
    )
  );
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 36px 20px
    calc(20px + max(var(--safe-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  border-radius: 28px 28px 20px 20px;
}
.sheet.stages-sheet h2 {
  margin: 0 0 12px;
  padding-right: 30px;
  font-size: 22px;
}
</style>
