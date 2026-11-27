import { ref, watch, onScopeDispose } from "vue";
/** Presentation only. Server amounts continue to drive payment decisions. */
export function useAnimatedAmount(
  source: () => string | number | null | undefined,
) {
  const animatedTotal = ref<string | number | null | undefined>(null);
  let amountFrame = 0;
  watch(source, (value, old) => {
    cancelAnimationFrame(amountFrame);
    if (
      value == null ||
      old == null ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      animatedTotal.value = value;
      return;
    }
    const from = Number(animatedTotal.value ?? old),
      target = Number(value),
      start = performance.now();
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(target) ||
      Math.abs(from) > Number.MAX_SAFE_INTEGER / 100 ||
      Math.abs(target) > Number.MAX_SAFE_INTEGER / 100
    ) {
      animatedTotal.value = value;
      return;
    }
    const tick = (now: number) => {
      const t = Math.min((now - start) / 300, 1);
      animatedTotal.value =
        t === 1
          ? value
          : Math.round(
              (from + (target - from) * (1 - Math.pow(1 - t, 3))) / 100,
            ) * 100;
      if (t < 1) amountFrame = requestAnimationFrame(tick);
    };
    amountFrame = requestAnimationFrame(tick);
  });
  onScopeDispose(() => cancelAnimationFrame(amountFrame));
  return animatedTotal;
}
