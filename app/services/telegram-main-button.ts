import type { MiniAppSdk } from "../types/host";
type ButtonState = {
  text: string;
  visible: boolean;
  busy: boolean;
  shine?: boolean;
};
// One owned SDK subscription; the caller shares the same action with HTML fallback.
export function bindMainButton(
  sdk: MiniAppSdk | null | undefined,
  action: () => void,
) {
  const button = sdk?.initData ? sdk.MainButton : null;
  if (!button?.onClick || !button?.offClick || !button?.setText) return null;
  button.onClick(action);
  let previous: Required<ButtonState> | undefined,
    destroyed = false;
  return {
    update({ text, visible, busy, shine = false }: ButtonState) {
      if (destroyed) return;
      if (!previous || previous.text !== text) button.setText!(text);
      if (!previous)
        button.setParams?.({ color: "#ffffff", text_color: "#11131e" });
      if (
        (!previous || previous.shine !== shine) &&
        sdk?.isVersionAtLeast?.("7.10")
      )
        button.setParams?.({ has_shine_effect: shine });
      if (!previous || previous.busy !== busy) {
        if (busy) {
          button.disable?.();
          button.showProgress?.(false);
        } else {
          button.hideProgress?.();
          button.enable?.();
        }
      }
      if (!previous || previous.visible !== visible) {
        if (visible) button.show?.();
        else button.hide?.();
      }
      previous = { text, visible, busy, shine };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      button.offClick(action);
      button.hideProgress?.();
      button.hide?.();
    },
  };
}
