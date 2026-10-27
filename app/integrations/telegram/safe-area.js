// Native profile reserves header space even before SDK insets arrive.
// Device safe area and Telegram content controls occupy separate areas.
export function profileNativeTop(sdk) {
  const inset = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);
  return (
    inset(sdk?.safeAreaInset?.top) +
    Math.max(48, inset(sdk?.contentSafeAreaInset?.top))
  );
}
