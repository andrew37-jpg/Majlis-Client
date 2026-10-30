export function configurationError(baseUrl: string | undefined, messenger = "telegram") {
  if (!["telegram", "max"].includes(messenger))
    return "Не настроен мессенджер приложения.";
  if (!baseUrl) return "Сервис пока не подключён. Адрес API не настроен.";
  try {
    const u = new URL(baseUrl);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.pathname === "/" &&
      !u.search &&
      !u.hash
    )
      return "";
  } catch {}
  return "Сервис пока недоступен: проверьте HTTPS-адрес API в настройках приложения.";
}

// Explicit opt-in must also work in a production build served through ngrok.
export function shouldSkipNgrokWarning(
  baseUrl: string,
  { development = false, ngrokWarning = false } = {},
) {
  if (ngrokWarning === true) return true;
  try {
    return (
      development &&
      /(^|\.)ngrok(-free)?\.(app|io)$/.test(new URL(baseUrl).hostname)
    );
  } catch {
    return false;
  }
}
