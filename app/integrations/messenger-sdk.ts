// Authentication must see the initialized host before choosing its transport.
export function loadMessengerSdk(provider: string): Promise<void> {
  if (provider === "max" ? window.WebApp?.initData : window.Telegram?.WebApp?.initData)
    return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = provider === "max"
      ? "https://st.max.ru/js/max-web-app.js"
      : "https://telegram.org/js/telegram-web-app.js";
    function finish(ok: boolean) {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      if (ok) resolve();
      else {
        script.remove();
        reject(new Error("Не удалось загрузить мессенджер. Проверьте соединение и попробуйте снова."));
      }
    }
    const timer = setTimeout(() => finish(false), 10_000);
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    document.head.append(script);
  });
}
