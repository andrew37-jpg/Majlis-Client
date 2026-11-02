<script setup lang="ts">
import UiInlineError from "~/components/ui/UiInlineError.vue";
import UiButton from "~/components/ui/UiButton.vue";
const recipient = defineModel<string>("recipient", { required: true });
const phone = defineModel<string>("phone", { required: true });
defineProps<{ editable: boolean; pending: boolean; phoneError: string }>();
defineEmits<{ save: []; clearError: [] }>();
</script>
<template>
  <form @submit.prevent="$emit('save')">
    <p>СДЭК выдаёт заказ по паспорту, поэтому ФИО как в документе.</p>
    <label
      >Фамилия, имя, отчество<input
        v-model="recipient"
        autocomplete="name"
        :readonly="!editable" /></label
    ><label
      >Телефон<input
        v-model="phone"
        autocomplete="tel"
        inputmode="tel"
        :class="{ invalid: phoneError }"
        :aria-invalid="!!phoneError"
        :readonly="!editable"
        @input="$emit('clearError')"
    /></label>
    <UiInlineError v-if="phoneError" class="av-error" role="alert">
      {{ phoneError }}
    </UiInlineError>
    <UiButton class="av-primary" :disabled="pending || !editable">
      Сохранить
    </UiButton>
    <p v-if="!editable">Изменение данных — через менеджера.</p>
  </form>
</template>
