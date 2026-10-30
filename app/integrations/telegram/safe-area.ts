import type { MiniAppSdk } from "../../types/host";
// Native profile reserves header space even before SDK insets arrive.
// Device safe area and Telegram content controls occupy separate areas.
export function profileNativeTop(sdk?: MiniAppSdk | null) {
  const inset = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  return (
    inset(sdk?.safeAreaInset?.top) +
    Math.max(48, inset(sdk?.contentSafeAreaInset?.top))
  );
}
