/** One read per bank opening; event bursts never become polling. */
export function observePaymentReturn(
  read: () => Promise<unknown>,
  windowTarget = window,
  documentTarget = document,
) {
  let armed = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function onReturn() {
    if (
      !armed ||
      disposed ||
      documentTarget.visibilityState === "hidden" ||
      timer
    )
      return;
    // focus, pageshow and visibilitychange may describe the same return.
    timer = setTimeout(() => {
      timer = undefined;
      if (!armed || disposed || documentTarget.visibilityState === "hidden")
        return;
      armed = false;
      void read();
    }, 150);
  }
  windowTarget.addEventListener("focus", onReturn);
  windowTarget.addEventListener("pageshow", onReturn);
  documentTarget.addEventListener("visibilitychange", onReturn);
  return {
    arm() {
      armed = true;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      windowTarget.removeEventListener("focus", onReturn);
      windowTarget.removeEventListener("pageshow", onReturn);
      documentTarget.removeEventListener("visibilitychange", onReturn);
    },
  };
}
