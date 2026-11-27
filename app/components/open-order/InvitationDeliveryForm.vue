<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  reactive,
  ref,
  watch,
} from "vue";
import { useRoute } from "#imports";
import DeliveryPicker from "./DeliveryPicker.vue";
import RecipientPhone from "./RecipientPhone.vue";
import UiField from "~/components/ui/UiField.vue";
import Icon from "~/components/ui/Icon.vue";
import UiButton from "~/components/ui/UiButton.vue";
import UiInlineError from "~/components/ui/UiInlineError.vue";
import { useService } from "~/composables/useService";
import { useDeliveryArea } from "~/composables/useDeliveryArea";
import DeliveryAreaNotice from "~/components/orders/DeliveryAreaNotice.vue";
import { isId } from "~/services/api/params";
import {
  invitationDraftKey,
  readInvitationDraft,
} from "~/services/invitation-draft";
import { isPublicOrderRoute } from "~/services/open-order";
import { hasRecipientName, hasRecipientPhone } from "~/services/recipient";
import type {
  InvitationContext,
  InvitationDelivery,
  InvitationMethod,
} from "~/types/invitation-delivery";

const props = defineProps<{
  startapp: string;
  telegramHref: string;
  draftMode: boolean;
}>();
const { invitationDelivery: adapter } = useService();
const route = useRoute();
const initialDraftQuery = route.query.draft;
const controller = new AbortController();
onScopeDispose(() => controller.abort());

type Phase =
  | "loading"
  | "loadError"
  | "invalid"
  | "editing"
  | "saving"
  | "saved";
const phase = ref<Phase>(props.draftMode || adapter ? "loading" : "editing");
const context = ref<InvitationContext | null>(null);
const recipient = ref("");
const phone = ref("");
const city = ref("");
const method = ref<InvitationMethod | "">("");
const error = ref("");
const form = ref<HTMLFormElement | null>(null);
const touched = reactive({
  recipient: false,
  phone: false,
  city: false,
  method: false,
});
const { area, detected, inRegion, regionalCdek, available } =
  useDeliveryArea(city);
watch(
  available,
  (allowed) => {
    if (method.value && method.value !== allowed) {
      method.value = "";
      touched.method = true;
    }
  },
  { flush: "sync" },
);
const errors = computed(() => ({
  recipient: hasRecipientName(recipient.value)
    ? ""
    : "Укажите фамилию и имя получателя.",
  phone: hasRecipientPhone("7" + phone.value)
    ? ""
    : "Введите 10 цифр после +7.",
  city: city.value.trim() ? "" : "Укажите город доставки.",
  method:
    method.value && method.value === available.value
      ? ""
      : "Выберите доступный способ получения.",
}));
function stillHere() {
  return (
    !controller.signal.aborted &&
    isPublicOrderRoute(route.path) &&
    (route.query.startapp ?? "") === props.startapp &&
    route.query.draft === initialDraftQuery
  );
}

async function resolveInvitation() {
  if (!adapter) return;
  phase.value = "loading";
  try {
    const order = await adapter.resolve(props.startapp, controller.signal);
    if (!stillHere()) return;
    if (order === null) {
      phase.value = "invalid";
      return;
    }
    if (
      !isId(order.orderId) ||
      typeof order.deliverySaved !== "boolean" ||
      (order.city !== null && typeof order.city !== "string")
    )
      throw new Error();
    // Preserve a typed city when the server still has none.
    if (context.value && context.value.orderId !== order.orderId) {
      phase.value = "invalid";
      return;
    }
    const knownCity = order.city?.trim() || null;
    if (context.value?.city && !knownCity) city.value = "";
    context.value = { ...order, city: knownCity };
    if (knownCity) city.value = knownCity;
    phase.value = order.deliverySaved ? "saved" : "editing";
  } catch {
    if (stillHere()) phase.value = "loadError";
  }
}
const draftNotice = ref("");
const hasDraft = ref(false);
let storageKey: string | undefined;

onMounted(async () => {
  if (!props.draftMode) return resolveInvitation();
  try {
    storageKey = await invitationDraftKey(props.startapp);
    if (!stillHere()) return;
    const saved = readInvitationDraft(window.sessionStorage, storageKey);
    if (saved) {
      recipient.value = saved.recipientName;
      phone.value = saved.phone.slice(2);
      city.value = saved.city;
      inRegion.value = saved.inRegion;
      regionalCdek.value = saved.regionalCdek;
      if (available.value === saved.method) method.value = saved.method;
      hasDraft.value = true;
      draftNotice.value = "Открыт сохранённый черновик.";
    }
  } catch {
    error.value =
      "Не удалось прочитать черновик в этой вкладке. Проверьте доступ к хранилищу браузера.";
  } finally {
    if (stillHere()) phase.value = "editing";
  }
});

watch(
  [recipient, phone, city, method, inRegion, regionalCdek],
  () => {
    draftNotice.value = "";
  },
  { flush: "sync" },
);

async function saveDraft(delivery: InvitationDelivery) {
  error.value = "";
  draftNotice.value = "";
  phase.value = "saving";
  try {
    storageKey ??= await invitationDraftKey(props.startapp);
    if (!stillHere()) return;
    window.sessionStorage.setItem(
      storageKey,
      JSON.stringify({
        ...delivery,
        inRegion: inRegion.value,
        regionalCdek: regionalCdek.value,
      }),
    );
    hasDraft.value = true;
    draftNotice.value = "Черновик сохранён в этой вкладке.";
    if (props.telegramHref) {
      phase.value = "saved";
      await openTelegram();
    }
  } catch {
    error.value =
      "Браузер не сохранил черновик. Разрешите хранение данных и попробуйте ещё раз.";
  } finally {
    if (stillHere() && phase.value === "saving") phase.value = "editing";
  }
}

function deleteDraft() {
  if (!storageKey) return;
  try {
    window.sessionStorage.removeItem(storageKey);
    hasDraft.value = false;
    recipient.value = phone.value = city.value = method.value = "";
    inRegion.value = regionalCdek.value = false;
    Object.assign(touched, {
      recipient: false,
      phone: false,
      city: false,
      method: false,
    });
    error.value = "";
    draftNotice.value = "Черновик удалён.";
  } catch {
    error.value =
      "Не удалось удалить черновик. Проверьте доступ к хранилищу браузера.";
  }
}

let lastAttempt: { draft: InvitationDelivery; key: string } | undefined;
async function submit() {
  if (
    phase.value !== "editing" ||
    (!props.draftMode && (!adapter || !context.value))
  )
    return;
  Object.assign(touched, {
    recipient: true,
    phone: true,
    city: true,
    method: true,
  });
  if (Object.values(errors.value).some(Boolean) || !method.value) {
    await nextTick();
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    return;
  }
  const delivery: InvitationDelivery = {
    recipientName: recipient.value.trim(),
    phone: "+7" + phone.value,
    city: context.value?.city || city.value.trim(),
    method: method.value,
  };
  if (props.draftMode) return saveDraft(delivery);
  if (!adapter || !context.value) return;
  const orderId = context.value.orderId;
  phase.value = "saving";
  error.value = "";
  try {
    const previous = lastAttempt?.draft;
    if (
      !lastAttempt ||
      !previous ||
      previous.recipientName !== delivery.recipientName ||
      previous.phone !== delivery.phone ||
      previous.method !== delivery.method ||
      previous.city !== delivery.city
    )
      lastAttempt = { draft: delivery, key: crypto.randomUUID() };
    const receipt = await adapter.save(
      {
        startapp: props.startapp,
        orderId,
        delivery,
        operationId: lastAttempt.key,
      },
      controller.signal,
    );
    if (!stillHere()) return;
    if (receipt.kind === "invalid") {
      phase.value = "invalid";
      return;
    }
    if (receipt.kind === "orderChanged") {
      lastAttempt = undefined;
      error.value = "Заказ изменился. Проверьте город и способ получения.";
      await resolveInvitation();
      return;
    }
    if (receipt.kind !== "saved" || receipt.orderId !== orderId)
      throw new Error();
  } catch {
    if (stillHere()) {
      error.value =
        "Не удалось подтвердить сохранение. Проверьте соединение и попробуйте ещё раз.";
      phase.value = "editing";
    }
    return;
  }
  lastAttempt = undefined;
  phase.value = "saved";
  recipient.value = phone.value = "";
  await openTelegram();
}

async function openTelegram() {
  await nextTick();
  if (stillHere()) {
    try {
      window.location.assign(props.telegramHref);
    } catch {
      /* Embedded browsers may require tapping the visible link. */
    }
  }
}
</script>

<template>
  <p v-if="phase === 'loading'" role="status">
    {{ draftMode ? "Открываем черновик…" : "Проверяем ссылку…" }}
  </p>
  <template v-else-if="phase === 'loadError'">
    <UiInlineError>Не удалось проверить ссылку на заказ.</UiInlineError>
    <UiButton class="order-entry-action" @click="resolveInvitation"
      >Повторить</UiButton
    >
  </template>
  <template v-else-if="phase === 'invalid'">
    <UiInlineError>Некорректная ссылка</UiInlineError>
    <p>Запросите новую персональную ссылку у менеджера.</p>
  </template>
  <template v-else-if="phase === 'saved'">
    <p role="status">
      {{
        draftMode
          ? "Черновик сохранён в этой вкладке. Если Telegram не открылся, нажмите кнопку ниже."
          : "Данные для доставки сохранены."
      }}
    </p>
    <a
      class="order-entry-action"
      :href="telegramHref"
      referrerpolicy="no-referrer"
      rel="noreferrer"
      >Открыть в Telegram</a
    >
  </template>
  <form v-else ref="form" novalidate @submit.prevent="submit">
    <p v-if="draftMode" class="availability">
      Тестовый черновик хранится только в этой вкладке. Используйте вымышленные
      данные. Менеджер их не увидит.
    </p>
    <p v-else-if="!adapter" class="availability" role="status">
      Сохранение данных временно недоступно. Вернитесь к этой ссылке позже.
    </p>
    <fieldset :disabled="phase === 'saving'" class="fields">
      <UiField
        >ФИО получателя
        <input
          v-model="recipient"
          required
          autocomplete="name"
          placeholder="Фамилия, имя, отчество"
          :aria-invalid="touched.recipient && !!errors.recipient"
          :aria-describedby="
            touched.recipient && errors.recipient ? 'name-error' : undefined
          "
          @blur="touched.recipient = true"
        />
      </UiField>
      <UiInlineError
        v-if="touched.recipient && errors.recipient"
        id="name-error"
        >{{ errors.recipient }}</UiInlineError
      >
      <RecipientPhone
        v-model="phone"
        :invalid="touched.phone && !!errors.phone"
        @blur="touched.phone = true"
      />
      <UiInlineError v-if="touched.phone && errors.phone" id="phone-error">{{
        errors.phone
      }}</UiInlineError>
      <UiField
        >Город доставки
        <input
          v-model="city"
          required
          :readonly="!!context?.city"
          autocomplete="address-level2"
          placeholder="Например, Иваново"
          :aria-invalid="touched.city && !!errors.city"
          :aria-describedby="
            touched.city && errors.city ? 'city-error' : undefined
          "
          @blur="touched.city = true"
        />
      </UiField>
      <UiInlineError v-if="touched.city && errors.city" id="city-error">{{
        errors.city
      }}</UiInlineError>
      <DeliveryAreaNotice
        v-model:in-region="inRegion"
        v-model:regional-cdek="regionalCdek"
        :area="area"
        :detected="detected"
      >
        <p>
          Для согласования отправьте точный адрес менеджеру, который прислал
          ссылку на заказ.
        </p>
      </DeliveryAreaNotice>
      <DeliveryPicker
        v-if="area !== 'region' || regionalCdek"
        v-model="method"
        :city="city.trim()"
        :available="available"
        :invalid="touched.method && !!errors.method"
      />
      <UiInlineError
        v-if="
          (area !== 'region' || regionalCdek) && touched.method && errors.method
        "
        id="method-error"
        >{{ errors.method }}</UiInlineError
      >
      <UiInlineError v-if="error">{{ error }}</UiInlineError>
      <UiButton
        class="order-entry-action"
        type="submit"
        :disabled="
          (!adapter && !draftMode) ||
          phase === 'saving' ||
          (area === 'region' && !regionalCdek)
        "
      >
        <Icon v-if="!draftMode && phase !== 'saving'" name="send" />
        {{
          phase === "saving"
            ? "Сохраняем…"
            : draftMode && !telegramHref
              ? "Сохранить черновик"
              : "Сохранить и открыть в Telegram"
        }}
      </UiButton>
      <p v-if="draftMode && draftNotice" role="status">{{ draftNotice }}</p>
      <UiButton
        v-if="draftMode && hasDraft"
        class="draft-clear"
        type="button"
        @click="deleteDraft"
        >Удалить черновик</UiButton
      >
    </fieldset>
  </form>
</template>

<style scoped>
form {
  text-align: left;
}
fieldset {
  min-width: 0;
  padding: 0;
  margin: 0;
  border: 0;
}
.fields {
  display: grid;
  gap: 15px;
}
.fields > label:not(.area-choice) {
  display: grid;
  gap: 6px;
  font: 500 13px/1.45 var(--font);
  color: #d8deeb;
}
.fields > label:not(.area-choice) input {
  box-sizing: border-box;
  width: 100%;
  min-height: var(--field-height);
  padding: 11px 13px;
  border: 1px solid var(--stroke);
  border-radius: var(--field-radius);
  background: var(--well);
  color: var(--ink);
  font: 420 16px/1.35 var(--font);
}
.draft-clear {
  min-height: 44px;
  color: var(--secondary);
  font: inherit;
  background: transparent;
  border: 0;
  text-decoration: underline;
  cursor: pointer;
}
input::placeholder {
  color: var(--placeholder);
}
input[aria-invalid="true"] {
  border-color: #ec9da7;
}
input:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
}
input[readonly] {
  color: var(--secondary);
}
p {
  margin: 0;
  line-height: 1.45;
}
.availability {
  color: var(--secondary);
  margin-bottom: 18px;
}
[role="alert"] {
  margin-top: -6px;
  color: #ffb7c0;
  font-size: 13px;
}
</style>
