import { onMounted, onScopeDispose, ref, watchEffect, type Ref } from "vue";
import { telegram } from "~/integrations/telegram";
import { money } from "~/services/adapters/order";
import { bindMainButton } from "~/services/telegram-main-button";
import type { CheckoutView } from "~/types/checkout";
import type { Order } from "~/types/domain";

interface MainButtonOptions {
  order: Readonly<Ref<Order | null>>;
  view: Readonly<Ref<CheckoutView>>;
  busy: Readonly<Ref<boolean>>;
  staged: Readonly<Ref<string>>;
  hasSheet: () => boolean;
  onClick: () => void;
}

export function useCheckoutMainButton({
  order,
  view,
  busy,
  staged,
  hasSheet,
  onClick,
}: MainButtonOptions) {
  const nativeMain = ref(false);
  let binding: ReturnType<typeof bindMainButton>;

  function buttonText() {
    if (view.value === "pickup")
      return staged.value ? `Выбрать · ${staged.value}` : "Выберите пункт";
    if (view.value === "success") return "Готово";
    return `Оплатить ${money(order.value?.total, order.value?.currency)}`;
  }

  onMounted(() => {
    binding = bindMainButton(telegram(), onClick);
    nativeMain.value = !!binding;
    if (binding)
      watchEffect(() => {
        binding?.update({
          text: buttonText(),
          visible:
            !!order.value &&
            order.value.source !== "avito" &&
            ["checkout", "product"].includes(view.value) &&
            !hasSheet(),
          busy: busy.value,
          shine: view.value === "checkout" && !busy.value,
        });
      });
  });
  onScopeDispose(() => binding?.destroy());
  return nativeMain;
}
