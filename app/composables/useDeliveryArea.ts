import { computed, ref, watch, type Ref } from "vue";
import {
  deliveryArea,
  invitationMethodFor,
} from "~/services/delivery-geography";

export function useDeliveryArea(
  city: Readonly<Ref<string>>,
  address?: Readonly<Ref<string | undefined | null>>,
) {
  const inRegion = ref(false);
  const regionalCdek = ref(false);
  const detected = computed(() => deliveryArea(city.value, address?.value));
  const area = computed(() =>
    detected.value === "other" && inRegion.value ? "region" : detected.value,
  );
  function reset() {
    inRegion.value = false;
    regionalCdek.value = false;
  }
  watch([city, () => address?.value], reset, { flush: "sync" });
  watch(
    area,
    () => {
      regionalCdek.value = false;
    },
    { flush: "sync" },
  );
  const available = computed(() =>
    invitationMethodFor(area.value, regionalCdek.value),
  );
  return { detected, area, inRegion, regionalCdek, available, reset };
}
