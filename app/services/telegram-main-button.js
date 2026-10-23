// One owned SDK subscription; the caller shares the same action with HTML fallback.
export function bindMainButton(sdk, action) {
  const button = sdk?.initData ? sdk.MainButton : null;
  if (!button?.onClick || !button?.offClick || !button?.setText) return null;
  button.onClick(action);
  return {
    update({ text, visible, busy, shine = false }) {
      button.setText(text);
      button.setParams?.({color:"#ffffff",text_color:"#11131e"});
      if (sdk.isVersionAtLeast?.("7.10"))
        button.setParams?.({ has_shine_effect: shine });
      if (busy) {
        button.disable?.();
        button.showProgress?.(false);
      } else {
        button.hideProgress?.();
        button.enable?.();
      }
      if (visible) button.show?.();
      else button.hide?.();
    },
    destroy() {
      button.offClick(action);
      button.hideProgress?.();
      button.hide?.();
    },
  };
}
