<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from "vue";
import Icon from "~/components/ui/Icon.vue";
import type { InvitationMethod } from "~/types/invitation-delivery";

const choice = defineModel<InvitationMethod | "">({ required: true });
const props = defineProps<{
  city: string;
  courierAvailable: boolean;
  invalid: boolean;
}>();
const items = [
  {
    value: "cdek",
    title: "СДЭК",
    icon: "truck",
    detail: "Получить в пункте выдачи",
  },
  {
    value: "pickup",
    title: "Самовывоз",
    icon: "bag",
    detail: "Забрать заказ лично",
  },
  {
    value: "moscowCourier",
    title: "Курьером по Москве",
    icon: "home",
    detail: "Доставка по адресу в Москве",
  },
] as const;
const current = computed(() =>
  items.find((item) => item.value === choice.value),
);
const dialog = ref<HTMLDialogElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const open = ref(false);
const id = useId();
let oldOverflow: string | undefined;
function show() {
  if (!dialog.value || dialog.value.open) return;
  dialog.value.showModal();
  oldOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  open.value = true;
  const first =
    dialog.value.querySelector<HTMLElement>('[aria-pressed="true"]') ??
    dialog.value.querySelector<HTMLElement>(".option:not(:disabled)");
  first?.focus({ preventScroll: true });
}
function unlock() {
  if (oldOverflow === undefined) return;
  document.documentElement.style.overflow = oldOverflow;
  oldOverflow = undefined;
}
function didClose() {
  unlock();
  open.value = false;
  trigger.value?.focus({ preventScroll: true });
}
function choose(value: InvitationMethod) {
  if (value === "moscowCourier" && !props.courierAvailable) return;
  choice.value = value;
  dialog.value?.close();
}
function outside(event: MouseEvent) {
  if (event.target !== dialog.value || !dialog.value) return;
  const r = dialog.value.getBoundingClientRect();
  if (
    event.clientX < r.left ||
    event.clientX > r.right ||
    event.clientY < r.top ||
    event.clientY > r.bottom
  )
    dialog.value.close();
}
onBeforeUnmount(unlock);
</script>
<template>
  <div class="method-field">
    <span :id="id + '-label'">Способ получения</span>
    <button
      ref="trigger"
      class="opener"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="id"
      :aria-labelledby="id + '-label ' + id + '-choice'"
      :aria-invalid="invalid"
      :aria-describedby="invalid ? 'method-error' : undefined"
      @click="show"
    >
      <span class="tile"><Icon :name="current?.icon || 'box'" /></span>
      <span :id="id + '-choice'">{{ current?.title || "Выбрать способ" }}</span>
      <span class="end"
        ><span v-if="current">Изменить</span><Icon name="arrow"
      /></span>
    </button>
    <Teleport to="body">
      <dialog
        :id="id"
        ref="dialog"
        class="delivery-dialog"
        :aria-labelledby="id + '-title'"
        @click="outside"
        @close="didClose"
      >
        <div class="grip" aria-hidden="true"></div>
        <header>
          <div>
            <h2 :id="id + '-title'">Как получить заказ?</h2>
            <p v-if="city" class="locality"><Icon name="pin" />{{ city }}</p>
            <p v-else class="prompt">Выберите удобный способ получения.</p>
          </div>
          <button
            class="close"
            type="button"
            aria-label="Закрыть"
            @click="dialog?.close()"
          >
            <Icon name="close" />
          </button>
        </header>
        <div class="options" role="group" aria-label="Способы получения">
          <button
            v-for="item in items"
            :key="item.value"
            type="button"
            :aria-label="item.title"
            :aria-describedby="id + '-' + item.value"
            class="option"
            :aria-pressed="choice === item.value"
            :disabled="item.value === 'moscowCourier' && !courierAvailable"
            @click="choose(item.value)"
          >
            <span class="tile"><Icon :name="item.icon" /></span>
            <span
              ><strong>{{ item.title }}</strong
              ><small :id="id + '-' + item.value">{{
                item.value === "moscowCourier" && !courierAvailable
                  ? city
                    ? "Доступно только в Москве"
                    : "Сначала укажите Москву в поле города"
                  : item.detail
              }}</small></span
            >
            <span class="marker" aria-hidden="true"
              ><Icon v-if="choice === item.value" name="check" /><Icon
                v-else-if="item.value === 'moscowCourier' && !courierAvailable"
                name="lock"
            /></span>
          </button>
        </div>
      </dialog>
    </Teleport>
  </div>
</template>
<style scoped>
.method-field {
  display: grid;
  gap: 6px;
  color: #d8deeb;
  font: 500 13px/1.45 var(--font);
}
.opener,
.option,
.close {
  appearance: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.opener {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  min-height: 50px;
  padding: 9px 13px;
  border-radius: var(--field-radius);
  border: 1px solid var(--stroke);
  background: var(--well);
  color: var(--ink);
  font: 500 15px/1.35 var(--font);
}
.tile {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  color: #bfcbed;
}
.tile svg {
  width: 21px;
  height: 21px;
}
.end {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: #b1bcd4;
  font-size: 12px;
  font-weight: 450;
}
.end svg {
  width: 15px;
  height: 15px;
}
.opener[aria-invalid="true"] {
  border-color: #ec9da7;
}
.delivery-dialog {
  box-sizing: border-box;
  position: fixed;
  inset: auto 0 0;
  margin: 0 auto;
  width: min(100%, 470px);
  max-width: none;
  max-height: calc(100vh - 18px);
  max-height: calc(100dvh - 18px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 10px 16px max(21px, env(safe-area-inset-bottom));
  border: 1px solid #394053;
  border-bottom: 0;
  border-radius: 24px 24px 0 0;
  background: #131824;
  color: var(--ink);
  text-align: left;
  font: 16px/1.4 var(--font);
  box-shadow: 0 -10px 50px #03060c55;
}
.delivery-dialog::backdrop {
  background: #030612a6;
  -webkit-backdrop-filter: blur(3px);
  backdrop-filter: blur(3px);
}
.grip {
  width: 34px;
  height: 4px;
  border-radius: 5px;
  background: #586173;
  margin: 0 auto 13px;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin: 0 3px 17px;
}
h2 {
  margin: 0;
  font: 510 clamp(19px, 4.8vw, 23px) / 1.3 var(--heading);
  letter-spacing: -0.046em;
}
header p {
  margin: 6px 0 0;
  color: var(--secondary);
  font-size: 14px;
}
.locality {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-wrap: anywhere;
}
.locality svg {
  width: 15px;
  height: 15px;
  flex: none;
}
.close {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: -8px -7px 0 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
}
.close svg {
  width: 15px;
  height: 15px;
  box-sizing: content-box;
  padding: 7px;
  background: #232937;
  border-radius: 50%;
  color: #d2d9e9;
}
.options {
  overflow: hidden;
  display: grid;
  border: 1px solid #343c4d;
  border-radius: 16px;
  background: #191f2b;
}
.option {
  position: relative;
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) 20px;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 74px;
  text-align: left;
  padding: 13px 14px;
  border: 0;
  background: transparent;
  color: var(--ink);
}
.option + .option::before {
  content: "";
  position: absolute;
  inset: 0 14px auto 62px;
  height: 1px;
  background: #343b4a;
}
.option .tile {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #252d3e;
  color: #ccd5eb;
}
.option strong,
.option small {
  display: block;
}
.option strong {
  font-size: 16px;
  font-weight: 550;
  line-height: 1.35;
}
.option small {
  margin-top: 3px;
  font-size: 13px;
  line-height: 1.35;
  color: var(--secondary);
}
.marker {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  justify-self: center;
  width: 16px;
  height: 16px;
  border: 1px solid #687183;
  border-radius: 50%;
}
.marker svg {
  width: 13px;
  height: 13px;
}
.option[aria-pressed="true"] {
  background: #202d4b;
}
.option[aria-pressed="true"] .tile {
  color: #c1d0ff;
  background: #334468;
}
.option[aria-pressed="true"] .marker {
  width: 19px;
  height: 19px;
  background: #aac0ff;
  color: #172642;
  border: 0;
}
.option:disabled {
  color: #a8b1c4;
  cursor: default;
}
.option:disabled .tile {
  background: #222837;
  color: #929cb3;
}
.option:disabled .marker {
  border: 0;
  color: #a0aac0;
}
.opener:focus-visible,
.close:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.option:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -3px;
  border-radius: 8px;
}
@media (hover: hover) {
  .opener:hover {
    border-color: #7786a3;
  }
  .option:enabled:hover {
    background: #28344b;
  }
}
@media (min-width: 600px) {
  .delivery-dialog {
    inset: 0;
    margin: auto;
    padding: 25px;
    border: 1px solid #394053;
    border-radius: 23px;
  }
  .grip {
    display: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .delivery-dialog[open] {
    animation: method-appear 180ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
  }
  @keyframes method-appear {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
}
</style>
