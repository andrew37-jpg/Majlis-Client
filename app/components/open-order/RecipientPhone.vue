<script setup lang="ts">
import { phoneDigits } from "~/services/recipient";
import { useId } from "vue";

const phone = defineModel<string>({ required: true });
defineProps<{ invalid: boolean }>();
defineEmits<{ blur: [] }>();
const inputId = useId();
function national(value: string) {
  const raw = phoneDigits(value);
  return /^[78]\d{10}$/.test(raw) ? raw.slice(1) : raw;
}
function beforeInput(event: InputEvent) {
  if (
    event.inputType !== "insertText" ||
    event.isComposing ||
    !event.cancelable
  )
    return;
  const input = event.currentTarget as HTMLInputElement;
  if (event.data && !/^\d+$/.test(event.data)) {
    if (!/\d/.test(event.data)) event.preventDefault();
    return;
  }
  // Allow replacements in the middle even when the number is already complete.
  if (
    event.data?.length === 1 &&
    input.value.length -
      ((input.selectionEnd ?? 0) - (input.selectionStart ?? 0)) >=
      10
  )
    event.preventDefault();
}
function onInput(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const raw = input.value;
  const value = national(raw);
  if (raw !== value) {
    const removedPrefix = phoneDigits(raw).length - value.length;
    const caret = Math.max(
      0,
      phoneDigits(raw.slice(0, input.selectionStart ?? raw.length)).length -
        removedPrefix,
    );
    input.value = value;
    input.setSelectionRange(caret, caret);
  }
  phone.value = value;
}
function paste(event: ClipboardEvent) {
  const input = event.currentTarget as HTMLInputElement;
  if (!event.clipboardData) return;
  event.preventDefault();
  const value = national(event.clipboardData.getData("text/plain"));
  if (!value) return;
  input.setRangeText(
    value,
    input.selectionStart ?? 0,
    input.selectionEnd ?? input.value.length,
    "end",
  );
  // Keep an overlong pasted number visible and invalid rather than silently saving its first digits.
  phone.value = input.value;
}
</script>
<template>
  <div class="phone-field">
    <label :for="inputId">Номер телефона</label>
    <div class="phone-entry" :class="{ invalid }">
      <span :id="inputId + '-code'" class="country"
        ><span class="sr">Код страны </span>+7</span
      >
      <input
        :id="inputId"
        :value="phone"
        type="tel"
        inputmode="numeric"
        autocomplete="tel-national"
        required
        pattern="[0-9]{10}"
        placeholder="900 123 45 67"
        :aria-invalid="invalid"
        :aria-describedby="inputId + '-code' + (invalid ? ' phone-error' : '')"
        @beforeinput="beforeInput"
        @input="onInput"
        @paste="paste"
        @blur="$emit('blur')"
      />
    </div>
  </div>
</template>
<style scoped>
.phone-field {
  display: grid;
  gap: 6px;
  color: #d8deeb;
  font: 500 13px/1.45 var(--font);
}
.phone-entry {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  min-height: var(--field-height);
  background: var(--well);
  border: 1px solid var(--stroke);
  border-radius: var(--field-radius);
}
.country {
  flex: none;
  margin-left: 13px;
  padding-right: 12px;
  color: #dce3f4;
  border-right: 1px solid #586175;
  font: 500 16px/1.2 var(--font);
}
input {
  box-sizing: border-box;
  font: 420 16px/1.35 var(--font);
  font-variant-numeric: tabular-nums;
  min-width: 0;
  width: 100%;
  padding: 11px 12px;
  background: none;
  border: 0;
  color: var(--ink);
  outline: none;
}
input::placeholder {
  color: var(--placeholder);
}
.phone-entry:focus-within {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
}
.phone-entry.invalid {
  border-color: #ec9da7;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
